/**
 * Unit tests for pure analytics functions.
 * No I/O, no Express, no DB — just data in, assertions out.
 */

process.env.NODE_ENV = 'test';

const {
  computeSummary,
  computeMonthlyTrends,
  computeCategoryBreakdown,
  filterTransactions,
} = require('../src/utils/analytics');

const { autoCategorize, generateSavingTips } = require('../src/utils/aiHelper');

// Dates as ISO strings (mirrors how Mongoose lean() serialises Date)
const SAMPLE_TRANSACTIONS = [
  { id: '1', type: 'income',  category: 'salary',        amount: 70000, date: new Date('2025-01-01T00:00:00.000Z'), createdAt: '2025-01-01T00:00:00.000Z' },
  { id: '2', type: 'expense', category: 'food',          amount: 4000,  date: new Date('2025-01-05T00:00:00.000Z'), createdAt: '2025-01-05T00:00:00.000Z' },
  { id: '3', type: 'expense', category: 'transport',     amount: 1500,  date: new Date('2025-01-10T00:00:00.000Z'), createdAt: '2025-01-10T00:00:00.000Z' },
  { id: '4', type: 'income',  category: 'freelance',     amount: 20000, date: new Date('2025-02-01T00:00:00.000Z'), createdAt: '2025-02-01T00:00:00.000Z' },
  { id: '5', type: 'expense', category: 'entertainment', amount: 3000,  date: new Date('2025-02-10T00:00:00.000Z'), createdAt: '2025-02-10T00:00:00.000Z' },
];

// ─── computeSummary ───────────────────────────────────────────────────────────

describe('computeSummary', () => {
  it('calculates totals correctly', () => {
    const result = computeSummary(SAMPLE_TRANSACTIONS);
    expect(result.totalIncome).toBe(90000);
    expect(result.totalExpenses).toBe(8500);
    expect(result.balance).toBe(81500);
    expect(result.transactionCount).toBe(5);
  });

  it('returns zeros for empty array', () => {
    const result = computeSummary([]);
    expect(result.totalIncome).toBe(0);
    expect(result.totalExpenses).toBe(0);
    expect(result.balance).toBe(0);
    expect(result.transactionCount).toBe(0);
  });

  it('handles income-only transactions', () => {
    const incomeOnly = SAMPLE_TRANSACTIONS.filter((t) => t.type === 'income');
    const result = computeSummary(incomeOnly);
    expect(result.totalExpenses).toBe(0);
    expect(result.balance).toBe(result.totalIncome);
  });

  it('handles expense-only transactions (negative balance)', () => {
    const expenseOnly = SAMPLE_TRANSACTIONS.filter((t) => t.type === 'expense');
    const result = computeSummary(expenseOnly);
    expect(result.totalIncome).toBe(0);
    expect(result.balance).toBe(-8500);
  });
});

// ─── computeMonthlyTrends ─────────────────────────────────────────────────────

describe('computeMonthlyTrends', () => {
  it('groups by month correctly', () => {
    const trends = computeMonthlyTrends(SAMPLE_TRANSACTIONS);
    expect(trends).toHaveLength(2);
    expect(trends[0].month).toBe('2025-01');
    expect(trends[1].month).toBe('2025-02');
  });

  it('computes per-month income and expenses', () => {
    const trends = computeMonthlyTrends(SAMPLE_TRANSACTIONS);
    const jan = trends.find((t) => t.month === '2025-01');
    expect(jan.income).toBe(70000);
    expect(jan.expenses).toBe(5500);
    expect(jan.balance).toBe(64500);
  });

  it('returns empty array for no transactions', () => {
    expect(computeMonthlyTrends([])).toEqual([]);
  });
});

// ─── computeCategoryBreakdown ─────────────────────────────────────────────────

describe('computeCategoryBreakdown', () => {
  it('groups expenses by category and sorts descending', () => {
    const breakdown = computeCategoryBreakdown(SAMPLE_TRANSACTIONS);
    // food 4000, entertainment 3000, transport 1500
    expect(breakdown[0].category).toBe('food');
    expect(breakdown[0].total).toBe(4000);
    expect(breakdown[0].count).toBe(1);
  });

  it('excludes income transactions', () => {
    const breakdown = computeCategoryBreakdown(SAMPLE_TRANSACTIONS);
    const hasIncome = breakdown.some((b) => b.category === 'salary' || b.category === 'freelance');
    expect(hasIncome).toBe(false);
  });

  it('returns empty array when no expenses', () => {
    const incomeOnly = SAMPLE_TRANSACTIONS.filter((t) => t.type === 'income');
    expect(computeCategoryBreakdown(incomeOnly)).toEqual([]);
  });
});

// ─── filterTransactions ───────────────────────────────────────────────────────

describe('filterTransactions', () => {
  it('filters by type', () => {
    const result = filterTransactions(SAMPLE_TRANSACTIONS, { type: 'income' });
    expect(result.every((t) => t.type === 'income')).toBe(true);
    expect(result).toHaveLength(2);
  });

  it('filters by category', () => {
    const result = filterTransactions(SAMPLE_TRANSACTIONS, { category: 'food' });
    expect(result).toHaveLength(1);
    expect(result[0].category).toBe('food');
  });

  it('filters by month', () => {
    const result = filterTransactions(SAMPLE_TRANSACTIONS, { month: '2025-01' });
    expect(result).toHaveLength(3);
  });

  it('filters by startDate and endDate', () => {
    const result = filterTransactions(SAMPLE_TRANSACTIONS, {
      startDate: '2025-01-05',
      endDate: '2025-01-31',
    });
    expect(result).toHaveLength(2); // food (jan-05) + transport (jan-10)
  });

  it('returns all when no filters given', () => {
    const result = filterTransactions(SAMPLE_TRANSACTIONS, {});
    expect(result).toHaveLength(SAMPLE_TRANSACTIONS.length);
  });
});

// ─── autoCategorize ───────────────────────────────────────────────────────────

describe('autoCategorize', () => {
  it('categorizes "Netflix subscription" as entertainment', () => {
    expect(autoCategorize('Netflix subscription')).toBe('entertainment');
  });

  it('categorizes "Swiggy order" as food', () => {
    expect(autoCategorize('Swiggy order')).toBe('food');
  });

  it('categorizes "Uber ride" as transport', () => {
    expect(autoCategorize('Uber ride to office')).toBe('transport');
  });

  it('categorizes "Amazon purchase" as shopping', () => {
    expect(autoCategorize('Amazon gadget purchase')).toBe('shopping');
  });

  it('returns null for unrecognized description', () => {
    expect(autoCategorize('random unknown thing xyz')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(autoCategorize('')).toBeNull();
  });
});

// ─── generateSavingTips ───────────────────────────────────────────────────────

describe('generateSavingTips', () => {
  const summary = { totalIncome: 70000, totalExpenses: 68000, balance: 2000 };
  const breakdown = [
    { category: 'food', total: 30000, count: 20 },
    { category: 'entertainment', total: 20000, count: 5 },
    { category: 'shopping', total: 18000, count: 8 },
  ];

  it('returns at least one tip', () => {
    const tips = generateSavingTips(breakdown, summary, {});
    expect(tips.length).toBeGreaterThan(0);
  });

  it('warns about budget overspend', () => {
    const tips = generateSavingTips(breakdown, summary, { monthlyBudget: 50000 });
    expect(tips.some((t) => t.includes('exceeded'))).toBe(true);
  });

  it('warns about savings shortfall', () => {
    const tips = generateSavingTips(breakdown, summary, { savingsTarget: 10000 });
    expect(tips.some((t) => t.includes('short of your savings target'))).toBe(true);
  });

  it('mentions low savings rate when balance is minimal', () => {
    const tips = generateSavingTips(breakdown, summary, {});
    expect(tips.some((t) => t.includes('savings rate'))).toBe(true);
  });

  it('returns healthy message for good savers', () => {
    const goodSummary = { totalIncome: 100000, totalExpenses: 30000, balance: 70000 };
    const tips = generateSavingTips([], goodSummary, {});
    expect(tips.some((t) => t.includes('Great job') || t.includes('healthy'))).toBe(true);
  });
});
