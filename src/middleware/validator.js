/**
 * validator.js  (UPDATED)
 *
 * Changes:
 *  - validateTransaction: accepts 'credit'/'debit' types; validates that the
 *    chosen category belongs to the correct side (credit vs debit).
 *  - validateTransactionUpdate: same cross-check.
 *  - All other validators unchanged.
 */

const { ValidationError } = require('../utils/errors');
const { CONSTANTS } = require('../config/constants');

const CREDIT          = CONSTANTS.ENUM.TRANSACTION_TYPES.CREDIT;
const DEBIT           = CONSTANTS.ENUM.TRANSACTION_TYPES.DEBIT;
const CREDIT_CATS     = new Set(Object.values(CONSTANTS.ENUM.CREDIT_CATEGORIES));
const DEBIT_CATS      = new Set(Object.values(CONSTANTS.ENUM.DEBIT_CATEGORIES));
const ALL_CATS        = new Set([...CREDIT_CATS, ...DEBIT_CATS]);
const VALID_TYPES     = [CREDIT, DEBIT];

/**
 * Ensure that the category belongs to the correct side.
 * Credit transactions must use a CREDIT category.
 * Debit  transactions must use a DEBIT  category.
 */
function crossCheck(type, category) {
  if (!category) return null;  // category is optional (auto-inferred)
  if (type === CREDIT && !CREDIT_CATS.has(category)) {
    return `Category "${category}" is not valid for a credit transaction. ` +
           `Credit categories: ${[...CREDIT_CATS].join(', ')}`;
  }
  if (type === DEBIT && !DEBIT_CATS.has(category)) {
    return `Category "${category}" is not valid for a debit transaction. ` +
           `Debit categories: ${[...DEBIT_CATS].join(', ')}`;
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validate POST /transactions body.
 */
function validateTransaction(req, res, next) {
  try {
    const { type, category, amount, date } = req.body;

    if (!type) throw new ValidationError('"type" is required');
    if (!VALID_TYPES.includes(type)) {
      throw new ValidationError(
        `"type" must be one of: ${VALID_TYPES.join(', ')}. Received: "${type}"`
      );
    }

    // Category cross-check (only when category is provided)
    if (category) {
      if (!ALL_CATS.has(category)) {
        throw new ValidationError(
          `"category" "${category}" is not recognised. ` +
          `Credit categories: ${[...CREDIT_CATS].join(', ')}. ` +
          `Debit categories: ${[...DEBIT_CATS].join(', ')}.`
        );
      }
      const err = crossCheck(type, category);
      if (err) throw new ValidationError(err);
    }

    if (amount === undefined || amount === null || amount === '') {
      throw new ValidationError('"amount" is required');
    }
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      throw new ValidationError('"amount" must be a positive number');
    }

    if (date !== undefined) {
      const parsedDate = new Date(date);
      if (isNaN(parsedDate.getTime())) {
        throw new ValidationError('"date" must be a valid ISO 8601 date string');
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Validate PATCH /transactions/:id body.
 */
function validateTransactionUpdate(req, res, next) {
  try {
    const { type, category, amount, date } = req.body;

    if (Object.keys(req.body).length === 0) {
      throw new ValidationError('Request body must not be empty');
    }

    if (type !== undefined && !VALID_TYPES.includes(type)) {
      throw new ValidationError(
        `"type" must be one of: ${VALID_TYPES.join(', ')}. Received: "${type}"`
      );
    }

    if (category !== undefined) {
      if (!ALL_CATS.has(category)) {
        throw new ValidationError(
          `"category" "${category}" is not recognised. ` +
          `Credit categories: ${[...CREDIT_CATS].join(', ')}. ` +
          `Debit categories: ${[...DEBIT_CATS].join(', ')}.`
        );
      }
      // If both type and category provided, cross-check them
      if (type) {
        const err = crossCheck(type, category);
        if (err) throw new ValidationError(err);
      }
    }

    if (amount !== undefined) {
      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        throw new ValidationError('"amount" must be a positive number');
      }
    }

    if (date !== undefined) {
      const parsedDate = new Date(date);
      if (isNaN(parsedDate.getTime())) {
        throw new ValidationError('"date" must be a valid ISO 8601 date string');
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Validate GET /transactions query params.
 */
function validateTransactionQuery(req, res, next) {
  try {
    const { type, category, startDate, endDate, month, sortBy, order } = req.query;

    if (type !== undefined && !VALID_TYPES.includes(type)) {
      throw new ValidationError(
        `Query param "type" must be one of: ${VALID_TYPES.join(', ')}. Received: "${type}"`
      );
    }

    if (category !== undefined && !ALL_CATS.has(category)) {
      throw new ValidationError(
        `Query param "category" "${category}" is not recognised.`
      );
    }

    if (startDate !== undefined && isNaN(new Date(startDate).getTime())) {
      throw new ValidationError('"startDate" must be a valid date string');
    }

    if (endDate !== undefined && isNaN(new Date(endDate).getTime())) {
      throw new ValidationError('"endDate" must be a valid date string');
    }

    if (month !== undefined && !/^\d{4}-\d{2}$/.test(month)) {
      throw new ValidationError('"month" must be in YYYY-MM format, e.g. "2025-01"');
    }

    const validSortFields = ['date', 'amount', 'createdAt'];
    if (sortBy !== undefined && !validSortFields.includes(sortBy)) {
      throw new ValidationError(
        `"sortBy" must be one of: ${validSortFields.join(', ')}. Received: "${sortBy}"`
      );
    }

    const validOrders = ['asc', 'desc'];
    if (order !== undefined && !validOrders.includes(order)) {
      throw new ValidationError(
        `"order" must be one of: ${validOrders.join(', ')}. Received: "${order}"`
      );
    }

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Validate user registration body.
 */
function validateUserRegistration(req, res, next) {
  try {
    const { name, email, password, phone, countryCode, gender } = req.body;

    const nameRegex = /^[A-Za-z. ]+$/;
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      throw new ValidationError('"name" must be at least 2 characters');
    }
    if (!nameRegex.test(name.trim())) {
      throw new ValidationError('"name" must contain only letters, spaces, and dots');
    }

    if (!email || typeof email !== 'string') {
      throw new ValidationError('"email" is required');
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw new ValidationError('"email" must be a valid email address');
    }

    if (!password || typeof password !== 'string') {
      throw new ValidationError('"password" is required');
    }
    const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
    if (!strongPassword.test(password)) {
      throw new ValidationError(
        '"password" must be at least 8 characters and contain an uppercase letter, a lowercase letter, a number, and a special character'
      );
    }

    if (!phone || typeof phone !== 'string' || phone.trim().length === 0) {
      throw new ValidationError('"phone" is required');
    }
    const phoneRegex = /^\+?[\d\s\-().]{7,15}$/;
    if (!phoneRegex.test(phone.trim())) {
      throw new ValidationError('"phone" must be a valid phone number');
    }

    if (countryCode !== undefined) {
      if (!/^\d{1,4}$/.test(String(countryCode).trim())) {
        throw new ValidationError('"countryCode" must be a numeric country dialling code (1–4 digits)');
      }
    }

    if (gender !== undefined) {
      const allowed = Object.values(CONSTANTS.ENUM.GENDER);
      if (!allowed.includes(gender.toUpperCase())) {
        throw new ValidationError(`"gender" must be one of: ${allowed.join(', ')}`);
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Validate user login body.
 */
function validateUserLogin(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email)    throw new ValidationError('"email" is required');
    if (!password) throw new ValidationError('"password" is required');
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Validate PATCH /users/me body.
 */
function validateUserUpdate(req, res, next) {
  try {
    if (!req.body || Object.keys(req.body).length === 0) {
      throw new ValidationError('Request body must not be empty');
    }

    const { name, phone, countryCode, gender } = req.body;
    const nameRegex = /^[A-Za-z. ]+$/;

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2) {
        throw new ValidationError('"name" must be at least 2 characters');
      }
      if (!nameRegex.test(name.trim())) {
        throw new ValidationError('"name" must contain only letters, spaces, and dots');
      }
    }

    if (phone !== undefined) {
      const phoneRegex = /^\+?[\d\s\-().]{7,15}$/;
      if (!phoneRegex.test(String(phone).trim())) {
        throw new ValidationError('"phone" must be a valid phone number');
      }
    }

    if (countryCode !== undefined) {
      if (!/^\d{1,4}$/.test(String(countryCode).trim())) {
        throw new ValidationError('"countryCode" must be a numeric country dialling code (1–4 digits)');
      }
    }

    if (gender !== undefined) {
      const allowed = Object.values(CONSTANTS.ENUM.GENDER);
      if (!allowed.includes(String(gender).toUpperCase())) {
        throw new ValidationError(`"gender" must be one of: ${allowed.join(', ')}`);
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Validate PATCH /users/me/preferences body.
 */
function validatePreferencesUpdate(req, res, next) {
  try {
    if (!req.body || Object.keys(req.body).length === 0) {
      throw new ValidationError('Request body must not be empty');
    }

    const { currency, monthlyBudget, savingsTarget } = req.body;
    const allowedCurrencies = Object.values(CONSTANTS.ENUM.CURRENCY);

    if (currency !== undefined && !allowedCurrencies.includes(currency)) {
      throw new ValidationError(`"currency" must be one of: ${allowedCurrencies.join(', ')}`);
    }

    if (monthlyBudget !== undefined) {
      const val = parseFloat(monthlyBudget);
      if (isNaN(val) || val < 0) {
        throw new ValidationError('"monthlyBudget" must be a non-negative number');
      }
    }

    if (savingsTarget !== undefined) {
      const val = parseFloat(savingsTarget);
      if (isNaN(val) || val < 0) {
        throw new ValidationError('"savingsTarget" must be a non-negative number');
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Validate POST /budget body.
 */
function validateBudget(req, res, next) {
  try {
    const { month, monthlyLimit, savingsTarget, categoryLimits } = req.body;

    if (month !== undefined && !/^\d{4}-\d{2}$/.test(month)) {
      throw new ValidationError('"month" must be in YYYY-MM format, e.g. "2025-03"');
    }

    if (monthlyLimit === undefined || monthlyLimit === null || monthlyLimit === '') {
      throw new ValidationError('"monthlyLimit" is required');
    }
    const limit = parseFloat(monthlyLimit);
    if (isNaN(limit) || limit <= 0) {
      throw new ValidationError('"monthlyLimit" must be a positive number');
    }

    if (savingsTarget !== undefined) {
      const st = parseFloat(savingsTarget);
      if (isNaN(st) || st < 0) {
        throw new ValidationError('"savingsTarget" must be a non-negative number');
      }
      if (st >= limit) {
        throw new ValidationError('"savingsTarget" must be less than "monthlyLimit"');
      }
    }

    if (categoryLimits !== undefined) {
      if (!Array.isArray(categoryLimits)) {
        throw new ValidationError('"categoryLimits" must be an array');
      }
      for (const cl of categoryLimits) {
        if (!cl.category || !ALL_CATS.has(cl.category)) {
          throw new ValidationError(
            `Category "${cl.category}" is invalid.`
          );
        }
        if (cl.limit === undefined || parseFloat(cl.limit) < 0) {
          throw new ValidationError(
            `Category limit for "${cl.category}" must be a non-negative number`
          );
        }
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  validateTransaction,
  validateTransactionUpdate,
  validateTransactionQuery,
  validateUserRegistration,
  validateUserLogin,
  validateUserUpdate,
  validatePreferencesUpdate,
  validateBudget,
};
