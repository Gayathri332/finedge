const {
  createTransaction,
  findById,
  findByUser,
  updateTransaction,
  softDeleteTransaction,
  TransactionModel,
} = require('../models/transactionModel');
const { NotFoundError, ForbiddenError } = require('../utils/errors');
const { filterTransactions } = require('../utils/analytics');
const cache = require('../utils/cache');

/**
 * Add a new transaction for a user.
 * Invalidates the summary cache after every write.
 */
async function addTransaction(userId, data) {
  return new Promise((resolve, reject) => {
    createTransaction({ userId, ...data }, (err, txn) => {
      if (err) return reject(err);
      cache.invalidateByPrefix(`summary:${userId}`);
      resolve(txn);
    });
  });
}

/**
 * Get all transactions for a user, with optional filtering and sorting.
 * @param {string} userId
 * @param {{ type?, category?, startDate?, endDate?, month?, sortBy?, order? }} query
 */
async function getTransactions(userId, query = {}) {
  const { sortBy = 'date', order = 'desc' } = query;

  const sortField = sortBy === 'amount' ? 'amount' : sortBy === 'createdAt' ? 'createdAt' : 'date';
  const sortOrder = order === 'asc' ? 1 : -1;
  const sort = { [sortField]: sortOrder, createdAt: sortOrder };

  const transactions = await findByUser(userId, query, sort);

  // Apply in-memory analytics filters (category grouping etc.) if needed
  return filterTransactions(transactions, query);
}

/**
 * Get a single transaction by ID — verifies ownership.
 */
async function getTransactionById(userId, id) {
  const txn = await findById(id);
  if (!txn || txn.isDeleted) throw new NotFoundError('Transaction');
  if (txn.userId.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not own this transaction');
  }
  return txn;
}

/**
 * Update a transaction by ID — verifies ownership.
 */
async function updateTransactionById(userId, id, updates) {
  const txn = await findById(id);
  if (!txn || txn.isDeleted) throw new NotFoundError('Transaction');
  if (txn.userId.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not own this transaction');
  }

  const updated = await updateTransaction(id, updates);
  cache.invalidateByPrefix(`summary:${userId}`);
  return updated;
}

/**
 * Delete a transaction by ID — verifies ownership (soft delete).
 */
async function deleteTransaction(userId, id) {
  const txn = await findById(id);
  if (!txn || txn.isDeleted) throw new NotFoundError('Transaction');
  if (txn.userId.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not own this transaction');
  }

  await softDeleteTransaction(id);
  cache.invalidateByPrefix(`summary:${userId}`);
}

module.exports = {
  addTransaction,
  getTransactions,
  getTransactionById,
  updateTransaction: updateTransactionById,
  deleteTransaction,
};
