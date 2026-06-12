/**
 * transactionController.js  (UPDATED)
 *
 * Changes from previous version:
 *  - Uses 'credit'/'debit' terminology throughout (was income/expense).
 *  - autoCategorize now receives the transaction type so it searches the
 *    correct keyword map (credit keywords vs debit keywords).
 *  - Budget pre-flight only runs on DEBIT transactions.
 *  - GET /transactions response includes runningBalance computed on the fly.
 *  - GET /transactions/categories  — NEW endpoint that returns the allowed
 *    categories for a given type (powers the front-end dropdown).
 *  - getSummary uses totalCredit / totalDebit / balance.
 */

const transactionService = require('../services/transactionService');
const { TransactionModel } = require('../models/transactionModel');
const {
  computeSummary,
  computeMonthlyTrends,
  computeCategoryBreakdown,
  filterTransactions,
} = require('../utils/analytics');
const { generateSavingTips, autoCategorize, getCategoriesForType } = require('../utils/aiHelper');
const { getUserById } = require('../services/userService');
const { preflightCheck } = require('../services/budgetService');
const cache = require('../utils/cache');
const { CONSTANTS } = require('../config/constants');

const CREDIT = CONSTANTS.ENUM.TRANSACTION_TYPES.CREDIT;
const DEBIT  = CONSTANTS.ENUM.TRANSACTION_TYPES.DEBIT;

// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /transactions/categories
 *
 * Returns the allowed categories for a given type so the front-end can build
 * the correct dropdown dynamically.
 *
 * Query param:  type  = 'credit' | 'debit'
 *
 * Response:
 * {
 *   type: 'credit',
 *   categories: ['salary','freelance','trading','investment','business','refund','gift','other_credit']
 * }
 */
function getCategories(req, res) {
  const { type } = req.query;

  if (!type || ![CREDIT, DEBIT].includes(type)) {
    return res.status(400).json({
      status: 'error',
      message: `"type" query param is required and must be "credit" or "debit"`,
    });
  }

  const categories = getCategoriesForType(type);
  res.status(200).json({ status: 'success', data: { type, categories } });
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /transactions
 *
 * Flow:
 *  1. Auto-categorize if category omitted (passes type so it searches the right map).
 *  2. For DEBIT transactions run budget pre-flight.
 *     → If savings are at risk AND user hasn't confirmed, return warning.
 *     → If user re-submits with confirmed:true, save normally.
 *  3. Save and return the transaction.
 *  4. Response includes an updated `runningBalance` snapshot.
 */
async function addTransaction(req, res, next) {
  try {
    let { type, category, amount, description, date, confirmed } = req.body;

    // ── Auto-categorize ────────────────────────────────────────────────────
    if (!category && description) {
      const result = autoCategorize(description, type);
      if (result) {
        category = result.category;
        // If user didn't pass type but description implies one, use the suggestion
        if (!type) type = result.suggestedType;
      }
    }

    // ── Budget pre-flight (DEBIT only, skip when user already confirmed) ──
    if (type === DEBIT && !confirmed) {
      const month = date ? new Date(date).toISOString().slice(0, 7) : undefined;
      const flight = await preflightCheck(req.user.id, Number(amount), month);

      if (flight.warning) {
        return res.status(200).json({
          status: 'warning',
          requiresConfirmation: true,
          message: flight.warning.message,
          warning: flight.warning,
          hint: 'Re-submit this request with { "confirmed": true } to proceed anyway.',
        });
      }
    }

    // ── Save ──────────────────────────────────────────────────────────────
    const txn = await transactionService.addTransaction(req.user.id, {
      type,
      category,
      amount,
      description,
      date,
    });

    // ── Running balance snapshot ───────────────────────────────────────────
    const runningBalance = await getRunningBalance(req.user.id);

    res.status(201).json({
      status: 'success',
      data: {
        transaction: txn,
        runningBalance,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /transactions
 *
 * Returns all transactions for the user.
 * Response includes:
 *   - transactions list
 *   - runningBalance: current all-time credit − debit
 *   - currentMonthSummary: credit, debit, balance for the current month
 */
async function getTransactions(req, res, next) {
  try {
    const transactions = await transactionService.getTransactions(req.user.id, req.query);

    // Always include a live balance snapshot
    const runningBalance     = await getRunningBalance(req.user.id);
    const currentMonthSummary = await getMonthSnapshot(req.user.id);

    res.status(200).json({
      status: 'success',
      data: {
        count: transactions.length,
        transactions,
        runningBalance,
        currentMonthSummary,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /transactions/:id
 */
async function getTransactionById(req, res, next) {
  try {
    const txn = await transactionService.getTransactionById(req.user.id, req.params.id);
    res.status(200).json({ status: 'success', data: { transaction: txn } });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * PATCH /transactions/:id
 *
 * Returns updated transaction + fresh runningBalance.
 */
async function updateTransaction(req, res, next) {
  try {
    const txn = await transactionService.updateTransaction(req.user.id, req.params.id, req.body);
    const runningBalance = await getRunningBalance(req.user.id);
    res.status(200).json({ status: 'success', data: { transaction: txn, runningBalance } });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * DELETE /transactions/:id
 *
 * Returns fresh runningBalance after deletion.
 */
async function deleteTransaction(req, res, next) {
  try {
    await transactionService.deleteTransaction(req.user.id, req.params.id);
    const runningBalance = await getRunningBalance(req.user.id);
    res.status(200).json({
      status: 'success',
      message: 'Transaction deleted successfully',
      data: { runningBalance },
    });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /summary
 *
 * Returns financial summary using credit/debit totals.
 * Cached per user per period.
 */
async function getSummary(req, res, next) {
  try {
    const userId = req.user.id;
    const { month } = req.query;

    if (month && !/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({
        status: 'error',
        message: '"month" must be in YYYY-MM format, e.g. "2025-01"',
      });
    }

    const cacheKey = `summary:${userId}:${month || 'all'}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      return res.status(200).json({ status: 'success', source: 'cache', data: cached });
    }

    const query = { userId, isDeleted: false };
    if (month) {
      const [year, mon] = month.split('-').map(Number);
      query.date = {
        $gte: new Date(year, mon - 1, 1),
        $lt:  new Date(year, mon, 1),
      };
    }
    const userTxns = await TransactionModel.find(query).lean();

    const filtered          = filterTransactions(userTxns, { month });
    const summary           = computeSummary(filtered);          // { totalCredit, totalDebit, balance }
    const monthlyTrends     = computeMonthlyTrends(filtered);    // [{ month, credit, debit, balance }]
    const categoryBreakdown = computeCategoryBreakdown(filtered); // debit spending by category

    let preferences = {};
    try {
      const user = await getUserById(userId);
      preferences = user.preferences || {};
    } catch (_) { /* non-critical */ }

    const savingTips = generateSavingTips(categoryBreakdown, summary, preferences);

    const responseData = {
      period: month || 'all-time',
      summary,
      monthlyTrends,
      categoryBreakdown,
      savingTips,
    };

    cache.set(cacheKey, responseData);

    res.status(200).json({ status: 'success', source: 'computed', data: responseData });
  } catch (err) {
    next(err);
  }
}

// ─── internal helpers ─────────────────────────────────────────────────────────

/**
 * Compute all-time running balance for a user.
 * Returns { totalCredit, totalDebit, balance }
 */
async function getRunningBalance(userId) {
  const txns = await TransactionModel.find({ userId, isDeleted: false }).lean();
  let totalCredit = 0;
  let totalDebit  = 0;
  for (const t of txns) {
    if (t.type === CREDIT) totalCredit += t.amount;
    else                   totalDebit  += t.amount;
  }
  return {
    totalCredit: Math.round(totalCredit * 100) / 100,
    totalDebit:  Math.round(totalDebit  * 100) / 100,
    balance:     Math.round((totalCredit - totalDebit) * 100) / 100,
  };
}

/**
 * Compute credit / debit / balance for the current calendar month.
 */
async function getMonthSnapshot(userId) {
  const now  = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to   = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const txns = await TransactionModel.find({
    userId,
    isDeleted: false,
    date: { $gte: from, $lt: to },
  }).lean();

  let credit = 0;
  let debit  = 0;
  for (const t of txns) {
    if (t.type === CREDIT) credit += t.amount;
    else                   debit  += t.amount;
  }
  return {
    month:   `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
    credit:  Math.round(credit * 100) / 100,
    debit:   Math.round(debit  * 100) / 100,
    balance: Math.round((credit - debit) * 100) / 100,
  };
}

module.exports = {
  getCategories,
  addTransaction,
  getTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
  getSummary,
};
