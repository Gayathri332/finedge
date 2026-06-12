const {
  findByUserAndMonth,
  createBudget,
  updateBudget,
  BudgetModel,
} = require('../models/budgetModel');
const { TransactionModel } = require('../models/transactionModel');
const { NotFoundError, ConflictError, ValidationError } = require('../utils/errors');
const { CONSTANTS } = require('../config/constants');

const CREDIT = CONSTANTS.ENUM.TRANSACTION_TYPES.CREDIT;
const DEBIT  = CONSTANTS.ENUM.TRANSACTION_TYPES.DEBIT;

// ─── helpers ──────────────────────────────────────────────────────────────────

function r(n) { return Math.round(n * 100) / 100; }

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

/**
 * Sum all non-deleted transactions for `userId` in `month`.
 * Returns { totalCredit, totalDebit, byCategory }
 *
 * byCategory only counts DEBIT transactions (spending breakdown).
 */
async function monthTransactionTotals(userId, month) {
  const [year, mon] = month.split('-').map(Number);
  const from = new Date(year, mon - 1, 1);
  const to   = new Date(year, mon,     1);

  const txns = await TransactionModel.find({
    userId,
    isDeleted: false,
    date: { $gte: from, $lt: to },
  }).lean();

  let totalCredit = 0;
  let totalDebit  = 0;
  const byCategory = {};

  for (const t of txns) {
    if (t.type === CREDIT) {
      totalCredit += t.amount;
    } else {
      totalDebit += t.amount;
      byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
    }
  }

  return {
    totalCredit:  r(totalCredit),
    totalDebit:   r(totalDebit),
    byCategory,
  };
}

// ─── public API ───────────────────────────────────────────────────────────────

/**
 * Create or overwrite the budget for a given month.
 */
async function setBudget(userId, data) {
  const { monthlyLimit, savingsTarget = 0, categoryLimits = [] } = data;
  const month = data.month || currentMonth();

  if (!monthlyLimit || monthlyLimit <= 0) {
    throw new ValidationError('"monthlyLimit" must be a positive number');
  }
  if (savingsTarget < 0) {
    throw new ValidationError('"savingsTarget" cannot be negative');
  }
  if (savingsTarget >= monthlyLimit) {
    throw new ValidationError('"savingsTarget" must be less than "monthlyLimit"');
  }

  const existing = await findByUserAndMonth(userId, month);

  if (existing) {
    return updateBudget(existing._id.toString(), {
      monthlyLimit,
      savingsTarget,
      categoryLimits,
    });
  }

  return new Promise((resolve, reject) => {
    createBudget({ userId, month, monthlyLimit, savingsTarget, categoryLimits }, (err, doc) => {
      if (err) {
        if (err.message && err.message.includes('E11000')) {
          return reject(new ConflictError(`A budget for ${month} already exists`));
        }
        return reject(err);
      }
      resolve(doc);
    });
  });
}

/**
 * Return the full live budget status for a month.
 *
 * ─── Response fields ──────────────────────────────────────────────────────────
 *
 *  monthlyLimit       — the base limit you set when creating the budget
 *  savingsTarget      — amount you want to protect (investment reserve)
 *  investmentReserve  — same as savingsTarget (friendly alias)
 *
 *  totalCredit        — sum of all CREDIT transactions this month
 *  totalDebit         — sum of all DEBIT  transactions this month
 *
 *  effectiveIncome    — monthlyLimit + totalCredit
 *                       "How much money do I actually have this month?"
 *
 *  spendableLimit     — effectiveIncome − savingsTarget
 *                       "How much can I spend without touching my savings?"
 *                       This INCREASES when you credit.
 *
 *  remainingSpendable — spendableLimit − totalDebit
 *                       "How much can I still spend today?"
 *                       This DECREASES when you debit, INCREASES when you credit.
 *
 *  balance            — same as remainingSpendable
 *                       Single number that answers "Am I in the green?"
 *
 *  savingsStatus      — on_track | at_risk | exceeded
 *  warningMessage     — human-readable alert (null when on_track)
 *
 *  categoryStatus     — per-category debit breakdown vs limits you set
 */
async function getBudgetStatus(userId, month) {
  const m = month || currentMonth();
  const budget = await findByUserAndMonth(userId, m);
  if (!budget) throw new NotFoundError(`Budget for ${m}`);

  const { totalCredit, totalDebit, byCategory } = await monthTransactionTotals(userId, m);

  // ── Core calculations ──────────────────────────────────────────────────────
  const effectiveIncome    = r(budget.monthlyLimit + totalCredit);
  const spendableLimit     = r(effectiveIncome - budget.savingsTarget);
  const remainingSpendable = r(spendableLimit  - totalDebit);
  const balance            = remainingSpendable;   // alias — same value

  // ── Savings status ─────────────────────────────────────────────────────────
  //   on_track  → totalDebit is within the spendable pool
  //   at_risk   → totalDebit has eaten into savingsTarget but not exceeded effectiveIncome
  //   exceeded  → totalDebit has exceeded effectiveIncome entirely
  let savingsStatus  = 'on_track';
  let warningMessage = null;

  if (totalDebit > effectiveIncome) {
    savingsStatus  = 'exceeded';
    const over     = r(totalDebit - effectiveIncome);
    warningMessage = `🚨 Total debits have exceeded your effective income of ₹${effectiveIncome.toLocaleString()} by ₹${over.toLocaleString()}.`;
  } else if (totalDebit > spendableLimit) {
    savingsStatus  = 'at_risk';
    const eaten    = r(totalDebit - spendableLimit);
    warningMessage = `⚠️  ₹${eaten.toLocaleString()} of your ₹${budget.savingsTarget.toLocaleString()} investment reserve has been used. Add credits or reduce spending to protect your savings.`;
  }

  // ── Per-category debit status ──────────────────────────────────────────────
  const categoryStatus = (budget.categoryLimits || []).map((cl) => {
    const spent     = r(byCategory[cl.category] || 0);
    const remaining = r(cl.limit - spent);
    return {
      category:  cl.category,
      spent,
      limit:     cl.limit,
      remaining,
      status:    spent >= cl.limit         ? 'exceeded'
               : spent >= cl.limit * 0.8  ? 'near_limit'
               :                            'ok',
    };
  });

  return {
    month:             m,
    monthlyLimit:      budget.monthlyLimit,
    savingsTarget:     budget.savingsTarget,
    investmentReserve: budget.savingsTarget,

    totalCredit,
    totalDebit,

    effectiveIncome,       // monthlyLimit + totalCredit
    spendableLimit,        // effectiveIncome − savingsTarget  (grows with credits)
    remainingSpendable,    // spendableLimit  − totalDebit     (live remaining budget)
    balance,               // same as remainingSpendable

    savingsStatus,
    warningMessage,

    categoryLimits:  budget.categoryLimits || [],
    categoryStatus,
  };
}

/**
 * Pre-flight check before saving a DEBIT transaction.
 *
 * Uses the same effectiveIncome formula so the warning threshold is
 * consistent with what getBudgetStatus shows.
 *
 * projected = currentMonthDebit + newAmount
 *
 * if projected > effectiveIncome  → MONTHLY_LIMIT_EXCEEDED
 * if projected > spendableLimit   → SAVINGS_AT_RISK
 * else                            → allowed, no warning
 */
async function preflightCheck(userId, amount, month) {
  const m = month || currentMonth();
  const budget = await findByUserAndMonth(userId, m);

  // No budget set → always allow
  if (!budget) return { allowed: true };

  const { totalCredit, totalDebit } = await monthTransactionTotals(userId, m);

  const effectiveIncome = r(budget.monthlyLimit + totalCredit);
  const spendableLimit  = r(effectiveIncome - budget.savingsTarget);
  const projected       = r(totalDebit + amount);

  if (projected > effectiveIncome) {
    const over = r(projected - effectiveIncome);
    return {
      allowed: true,
      warning: {
        code:              'MONTHLY_LIMIT_EXCEEDED',
        message:           `This debit of ₹${amount.toLocaleString()} will exceed your effective income of ₹${effectiveIncome.toLocaleString()} by ₹${over.toLocaleString()}. Are you sure you want to proceed?`,
        currentDebit:      totalDebit,
        projectedDebit:    projected,
        effectiveIncome,
        spendableLimit,
        savingsTarget:     budget.savingsTarget,
        overBy:            over,
      },
    };
  }

  if (projected > spendableLimit) {
    const shortfall = r(projected - spendableLimit);
    return {
      allowed: true,
      warning: {
        code:              'SAVINGS_AT_RISK',
        message:           `This debit will use ₹${shortfall.toLocaleString()} of your ₹${budget.savingsTarget.toLocaleString()} investment reserve. You set this aside as savings — are you sure you want to proceed?`,
        currentDebit:      totalDebit,
        projectedDebit:    projected,
        effectiveIncome,
        spendableLimit,
        savingsTarget:     budget.savingsTarget,
        shortfall,
      },
    };
  }

  return { allowed: true };
}

/**
 * List all budget documents for a user (newest first).
 */
async function listBudgets(userId) {
  return BudgetModel
    .find({ userId, isDeleted: false })
    .sort({ month: -1 })
    .lean();
}

/**
 * Soft-delete a budget by ID (verifies ownership).
 */
async function deleteBudget(userId, budgetId) {
  const budget = await BudgetModel.findById(budgetId);
  if (!budget || budget.isDeleted) throw new NotFoundError('Budget');
  if (budget.userId.toString() !== userId.toString()) {
    throw new Error('You do not own this budget');
  }
  await updateBudget(budgetId, { isDeleted: true });
}

module.exports = {
  setBudget,
  getBudgetStatus,
  preflightCheck,
  listBudgets,
  deleteBudget,
};