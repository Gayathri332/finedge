/**
 * analytics.js  (UPDATED)
 *
 * Change: uses CREDIT / DEBIT instead of income / expense throughout.
 *
 * - computeSummary     → totalCredit, totalDebit, balance, transactionCount
 * - computeMonthlyTrends → per-month credit / debit / balance
 * - computeCategoryBreakdown → groups DEBIT transactions by category (spending breakdown)
 * - filterTransactions → unchanged API, works with credit/debit values
 */

const { CONSTANTS } = require('../config/constants');

const CREDIT = CONSTANTS.ENUM.TRANSACTION_TYPES.CREDIT;  // 'credit'
const DEBIT  = CONSTANTS.ENUM.TRANSACTION_TYPES.DEBIT;   // 'debit'

// ─── helpers ──────────────────────────────────────────────────────────────────

function round(n) { return Math.round(n * 100) / 100; }

function toISO(date) {
  if (!date) return '';
  return (date instanceof Date ? date : new Date(date)).toISOString();
}

// ─── public API ───────────────────────────────────────────────────────────────

/**
 * Compute totals from an array of transaction documents.
 *
 * @param {object[]} transactions
 * @returns {{
 *   totalCredit: number,
 *   totalDebit: number,
 *   balance: number,
 *   transactionCount: number
 * }}
 */
function computeSummary(transactions) {
  let totalCredit = 0;
  let totalDebit  = 0;

  for (const txn of transactions) {
    if (txn.type === CREDIT) totalCredit += txn.amount;
    else                     totalDebit  += txn.amount;
  }

  return {
    totalCredit:      round(totalCredit),
    totalDebit:       round(totalDebit),
    balance:          round(totalCredit - totalDebit),
    transactionCount: transactions.length,
  };
}

/**
 * Group transactions by calendar month and compute per-month totals.
 *
 * @param {object[]} transactions
 * @returns {Array<{ month: string, credit: number, debit: number, balance: number }>}
 */
function computeMonthlyTrends(transactions) {
  const monthMap = {};

  for (const txn of transactions) {
    const iso   = toISO(txn.date);
    const month = iso.slice(0, 7); // "YYYY-MM"
    if (!month) continue;

    if (!monthMap[month]) {
      monthMap[month] = { credit: 0, debit: 0 };
    }
    if (txn.type === CREDIT) monthMap[month].credit += txn.amount;
    else                     monthMap[month].debit  += txn.amount;
  }

  return Object.entries(monthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, { credit, debit }]) => ({
      month,
      credit:  round(credit),
      debit:   round(debit),
      balance: round(credit - debit),
    }));
}

/**
 * Group DEBIT transactions by category and sort by total descending.
 * (This is the spending breakdown — credit transactions are not categorised here.)
 *
 * @param {object[]} transactions
 * @returns {Array<{ category: string, total: number, count: number }>}
 */
function computeCategoryBreakdown(transactions) {
  const categoryMap = {};

  for (const txn of transactions) {
    if (txn.type !== DEBIT) continue;   // only debit spending is broken down
    if (!categoryMap[txn.category]) {
      categoryMap[txn.category] = { total: 0, count: 0 };
    }
    categoryMap[txn.category].total += txn.amount;
    categoryMap[txn.category].count += 1;
  }

  return Object.entries(categoryMap)
    .sort(([, a], [, b]) => b.total - a.total)
    .map(([category, { total, count }]) => ({
      category,
      total: round(total),
      count,
    }));
}

/**
 * Filter a transaction array by type, category, date range, or month.
 *
 * @param {object[]} transactions
 * @param {{ type?, category?, startDate?, endDate?, month? }} opts
 * @returns {object[]}
 */
function filterTransactions(transactions, { type, category, startDate, endDate, month } = {}) {
  return transactions.filter((txn) => {
    if (type     && txn.type     !== type)     return false;
    if (category && txn.category !== category) return false;

    const txnDate = new Date(txn.date);

    if (startDate && txnDate < new Date(startDate)) return false;
    if (endDate   && txnDate > new Date(endDate))   return false;

    if (month) {
      const iso = toISO(txn.date);
      if (!iso.startsWith(month)) return false;
    }

    return true;
  });
}

module.exports = {
  computeSummary,
  computeMonthlyTrends,
  computeCategoryBreakdown,
  filterTransactions,
};
