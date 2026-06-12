/**
 * constants.js  (UPDATED)
 *
 * Key change:
 *   TRANSACTION_TYPES now uses CREDIT / DEBIT instead of income / expense.
 *
 *   CREDIT = money coming IN  (salary, trading profit, refund, gift, etc.)
 *   DEBIT  = money going OUT  (food, shopping, rent, etc.)
 *
 *   Categories are split into two groups:
 *     CREDIT_CATEGORIES  — shown in the "Credit" dropdown
 *     DEBIT_CATEGORIES   — shown in the "Debit" dropdown
 *
 *   TRANSACTION_CATEGORIES still holds every value (for DB enum validation).
 */

const CONSTANTS = {
  // ─── MongoDB ───────────────────────────────────────────────────────────────
  MONGODB_RETRY_COUNT: 5,
  MONGODB_RECONNECT_INTERVAL: 5000,
  MONGODB_RETRY_DELAY_MS: 5000,

  // ─── Collection Names ──────────────────────────────────────────────────────
  COLLECTIONS: {
    USER_COLLECTION:        'users',
    TRANSACTION_COLLECTION: 'transactions',
    BUDGET_COLLECTION:      'budgets',
  },

  // ─── Enums ─────────────────────────────────────────────────────────────────
  ENUM: {
    ROLES: {
      ADMIN: 'ADMIN',
      USER:  'USER',
    },

    GENDER: {
      MALE:   'MALE',
      FEMALE: 'FEMALE',
    },

    // ── CREDIT / DEBIT (replaces income / expense) ────────────────────────
    TRANSACTION_TYPES: {
      CREDIT: 'credit',   // money IN  → adds to running balance
      DEBIT:  'debit',    // money OUT → subtracts from running balance
    },

    // ── Credit categories — shown when user picks "Credit" ────────────────
    CREDIT_CATEGORIES: {
      SALARY:        'salary',
      FREELANCE:     'freelance',
      TRADING:       'trading',       // ← NEW (earn from stock / crypto trading)
      INVESTMENT:    'investment',    // dividends, mutual fund returns, etc.
      BUSINESS:      'business',      // business revenue
      REFUND:        'refund',        // money returned / refunded
      GIFT:          'gift',
      OTHER_CREDIT:  'other_credit',
    },

    // ── Debit categories — shown when user picks "Debit" ─────────────────
    DEBIT_CATEGORIES: {
      FOOD:          'food',
      TRANSPORT:     'transport',
      ENTERTAINMENT: 'entertainment',
      UTILITIES:     'utilities',
      HEALTH:        'health',
      EDUCATION:     'education',
      SHOPPING:      'shopping',
      RENT:          'rent',
      INVESTMENT_OUT:'investment_out', // money PUT into an investment (SIP, etc.)
      OTHER_DEBIT:   'other_debit',
    },

    // ── Combined — used for DB Schema enum (all valid values) ─────────────
    get TRANSACTION_CATEGORIES() {
      return {
        ...CONSTANTS.ENUM.CREDIT_CATEGORIES,
        ...CONSTANTS.ENUM.DEBIT_CATEGORIES,
      };
    },

    CURRENCY: {
      INR: 'INR',
      USD: 'USD',
      EUR: 'EUR',
      GBP: 'GBP',
    },
  },

  // ─── HTTP ──────────────────────────────────────────────────────────────────
  HTTP: {
    OK:                    200,
    CREATED:               201,
    BAD_REQUEST:           400,
    UNAUTHORIZED:          401,
    FORBIDDEN:             403,
    NOT_FOUND:             404,
    CONFLICT:              409,
    INTERNAL_SERVER_ERROR: 500,
  },
};

module.exports = { CONSTANTS };
