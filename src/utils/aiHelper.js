/**
 * aiHelper.js  (UPDATED)
 *
 * Changes:
 *  - autoCategorize now handles BOTH credit and debit descriptions.
 *    If a description implies income (salary, trading, refund…) it returns a
 *    credit category.  Otherwise it falls back to the debit keyword map.
 *  - generateSavingTips updated to use totalCredit / totalDebit / balance
 *    (was totalIncome / totalExpenses).
 */

const { CONSTANTS } = require('../config/constants');

// ── Credit keyword map ───────────────────────────────────────────────────────
const CREDIT_KEYWORDS = {
  salary: [
    'salary', 'wages', 'payroll', 'ctc', 'monthly pay', 'pay credit',
    'neft salary', 'salary credit',
  ],
  freelance: [
    'freelance', 'client payment', 'project payment', 'upwork', 'fiverr',
    'consulting fee', 'gig',
  ],
  trading: [
    'trading', 'trade profit', 'stock profit', 'zerodha', 'groww profit',
    'crypto profit', 'crypto gain', 'nse', 'bse', 'equity gain', 'f&o profit',
    'option profit', 'intraday', 'swing trade',
  ],
  investment: [
    'dividend', 'mutual fund', 'sip return', 'fd interest', 'rd maturity',
    'bond interest', 'ppf', 'nps', 'interest credited', 'returns',
  ],
  business: [
    'business income', 'sales', 'revenue', 'b2b payment', 'invoice paid',
  ],
  refund: [
    'refund', 'cashback', 'returned', 'reversal', 'reimbursement',
    'money back', 'zomato refund', 'amazon refund', 'paytm cashback',
  ],
  gift: [
    'gift', 'birthday money', 'bonus', 'incentive', 'reward',
  ],
};

// ── Debit keyword map ────────────────────────────────────────────────────────
const DEBIT_KEYWORDS = {
  food: [
    'grocery', 'groceries', 'restaurant', 'zomato', 'swiggy', 'food', 'lunch',
    'dinner', 'breakfast', 'cafe', 'coffee', 'hotel', 'eat', 'meal', 'snack',
    'blinkit', 'zepto', 'bigbasket',
  ],
  transport: [
    'uber', 'ola', 'rapido', 'bus', 'train', 'metro', 'taxi', 'auto', 'petrol',
    'fuel', 'toll', 'parking', 'flight', 'airfare', 'transport', 'irctc',
  ],
  entertainment: [
    'netflix', 'spotify', 'prime', 'hotstar', 'movie', 'cinema', 'game', 'gaming',
    'concert', 'event', 'subscription', 'streaming', 'entertainment', 'bookmyshow',
  ],
  utilities: [
    'electricity', 'water', 'internet', 'wifi', 'broadband', 'phone', 'mobile',
    'recharge', 'bill', 'gas', 'maintenance', 'utility', 'dth',
  ],
  health: [
    'doctor', 'hospital', 'medicine', 'medical', 'pharmacy', 'health', 'gym',
    'fitness', 'yoga', 'insurance', 'clinic', 'dentist', 'apollo',
  ],
  education: [
    'course', 'book', 'tuition', 'college', 'school', 'udemy', 'coursera',
    'training', 'workshop', 'exam', 'fee', 'education',
  ],
  shopping: [
    'amazon', 'flipkart', 'myntra', 'shopping', 'clothes', 'shirt', 'shoes',
    'electronics', 'gadget', 'meesho', 'online', 'purchase', 'nykaa',
  ],
  rent: [
    'rent', 'lease', 'housing', 'pg', 'hostel', 'accommodation',
  ],
  investment_out: [
    'sip', 'invested', 'mutual fund purchase', 'stock buy', 'fd created',
    'rd installment', 'ppf deposit', 'nps contribution',
  ],
};

// ─── public API ───────────────────────────────────────────────────────────────

/**
 * Auto-categorize a transaction description.
 *
 * Checks credit keywords first, then debit.
 * Returns { category, suggestedType } so the controller can also suggest
 * the correct type if the user omitted it.
 *
 * @param {string} description
 * @param {string} [type]  - 'credit' | 'debit' | undefined
 * @returns {{ category: string, suggestedType: string } | null}
 */
function autoCategorize(description, type) {
  if (!description) return null;
  const lower = description.toLowerCase();

  const CREDIT = CONSTANTS.ENUM.TRANSACTION_TYPES.CREDIT;
  const DEBIT  = CONSTANTS.ENUM.TRANSACTION_TYPES.DEBIT;

  // If type is explicitly credit, only check credit keywords
  if (type === CREDIT) {
    for (const [category, keywords] of Object.entries(CREDIT_KEYWORDS)) {
      if (keywords.some((kw) => lower.includes(kw))) {
        return { category, suggestedType: CREDIT };
      }
    }
    return { category: CONSTANTS.ENUM.CREDIT_CATEGORIES.OTHER_CREDIT, suggestedType: CREDIT };
  }

  // If type is explicitly debit, only check debit keywords
  if (type === DEBIT) {
    for (const [category, keywords] of Object.entries(DEBIT_KEYWORDS)) {
      if (keywords.some((kw) => lower.includes(kw))) {
        return { category, suggestedType: DEBIT };
      }
    }
    return { category: CONSTANTS.ENUM.DEBIT_CATEGORIES.OTHER_DEBIT, suggestedType: DEBIT };
  }

  // No type given — check credit first, then debit
  for (const [category, keywords] of Object.entries(CREDIT_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return { category, suggestedType: CREDIT };
    }
  }
  for (const [category, keywords] of Object.entries(DEBIT_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return { category, suggestedType: DEBIT };
    }
  }

  return null;
}

/**
 * Generate personalised saving tips.
 * Updated to use totalCredit / totalDebit / balance (was income / expenses).
 *
 * @param {Array<{ category: string, total: number }>} categoryBreakdown
 * @param {{ totalCredit: number, totalDebit: number, balance: number }} summary
 * @param {{ monthlyBudget?: number, savingsTarget?: number }} preferences
 * @returns {string[]}
 */
function generateSavingTips(categoryBreakdown, summary, preferences = {}) {
  const tips = [];
  const { totalCredit, totalDebit, balance } = summary;

  // Budget overspend check
  if (preferences.monthlyBudget && totalDebit > preferences.monthlyBudget) {
    const over = (totalDebit - preferences.monthlyBudget).toFixed(2);
    tips.push(
      `You have exceeded your monthly budget by ₹${over}. Review your discretionary spending.`
    );
  }

  // Savings target check
  if (preferences.savingsTarget && balance < preferences.savingsTarget) {
    const shortfall = (preferences.savingsTarget - balance).toFixed(2);
    tips.push(
      `You are ₹${shortfall} short of your savings target. Consider reducing non-essential expenses.`
    );
  }

  // High-spend category tips (debit)
  const tipsByCategory = {
    food:
      'Your food spend is high. Try meal prepping or cooking at home more often.',
    entertainment:
      'Entertainment expenses are significant. Audit your subscriptions and cancel unused ones.',
    shopping:
      'Shopping is your top spend. Consider a 24-hour rule before impulse purchases.',
    transport:
      'Transport costs are high. Carpooling or public transport can reduce this substantially.',
    utilities:
      'Utility bills are elevated. Check for energy-saving opportunities at home.',
  };

  const topCategories = categoryBreakdown.slice(0, 3).map((c) => c.category);
  for (const cat of topCategories) {
    if (tipsByCategory[cat]) tips.push(tipsByCategory[cat]);
  }

  // Savings ratio advice
  if (totalCredit > 0) {
    const savingsRatio = (balance / totalCredit) * 100;
    if (savingsRatio < 10) {
      tips.push(
        `Your savings rate is only ${savingsRatio.toFixed(1)}%. The 50-30-20 rule recommends saving at least 20%.`
      );
    } else if (savingsRatio >= 30) {
      tips.push(
        `Great job! You are saving ${savingsRatio.toFixed(1)}% of your credits. Consider investing the surplus.`
      );
    }
  }

  if (tips.length === 0) {
    tips.push('Your finances look healthy! Keep tracking to maintain this balance.');
  }

  return tips;
}

/**
 * Return the allowed categories for a given type.
 * Useful for front-end dropdowns: call GET /transactions/categories?type=credit
 *
 * @param {'credit'|'debit'} type
 * @returns {string[]}
 */
function getCategoriesForType(type) {
  if (type === CONSTANTS.ENUM.TRANSACTION_TYPES.CREDIT) {
    return Object.values(CONSTANTS.ENUM.CREDIT_CATEGORIES);
  }
  return Object.values(CONSTANTS.ENUM.DEBIT_CATEGORIES);
}

module.exports = { autoCategorize, generateSavingTips, getCategoriesForType };
