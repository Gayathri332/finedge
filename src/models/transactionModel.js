/**
 * transactionModel.js  (UPDATED)
 *
 * Changes from original:
 *  - type enum: 'credit' | 'debit'  (was income | expense)
 *  - category enum: combined CREDIT_CATEGORIES + DEBIT_CATEGORIES
 *  - Swagger schema updated to reflect new values and explain credit/debit logic
 */

const { addJson, findJsonInJsonArray } = require('../utils/helper');
const { config } = require('../config/config');
const { CONSTANTS } = require('../config/constants');
const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * @swagger
 * components:
 *   schemas:
 *     Transaction:
 *       type: object
 *       required:
 *         - userId
 *         - type
 *         - category
 *         - amount
 *       properties:
 *         _id:
 *           type: string
 *           format: ObjectId
 *           example: "6512c5f3e4b09a12d8f42b99"
 *         userId:
 *           type: string
 *           format: ObjectId
 *           example: "6512c5f3e4b09a12d8f42b68"
 *         type:
 *           type: string
 *           enum: ["credit", "debit"]
 *           description: >
 *             **credit** — money coming IN (salary, trading profit, refund, gift…).
 *             Adds to your running balance.
 *             **debit** — money going OUT (food, rent, shopping…).
 *             Subtracts from your running balance.
 *           example: "debit"
 *         category:
 *           type: string
 *           description: >
 *             Credit categories: salary, freelance, trading, investment, business, refund, gift, other_credit.
 *             Debit categories: food, transport, entertainment, utilities, health, education, shopping, rent, investment_out, other_debit.
 *           example: "food"
 *         amount:
 *           type: number
 *           minimum: 0.01
 *           example: 450.00
 *         description:
 *           type: string
 *           example: "Lunch at Zomato"
 *         date:
 *           type: string
 *           format: date-time
 *           example: "2025-03-15T12:00:00.000Z"
 *         isDeleted:
 *           type: boolean
 *           example: false
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 *
 *     TransactionInput:
 *       type: object
 *       required:
 *         - type
 *         - amount
 *       properties:
 *         type:
 *           type: string
 *           enum: ["credit", "debit"]
 *           description: >
 *             Choose **credit** when money is coming IN (salary, trading profit, refund…).
 *             Choose **debit** when money is going OUT (food, shopping, rent…).
 *           example: "debit"
 *         category:
 *           type: string
 *           description: >
 *             Optional — auto-inferred from description if omitted.
 *             Credit: salary | freelance | trading | investment | business | refund | gift | other_credit
 *             Debit:  food | transport | entertainment | utilities | health | education | shopping | rent | investment_out | other_debit
 *           example: "food"
 *         amount:
 *           type: number
 *           minimum: 0.01
 *           example: 450
 *         description:
 *           type: string
 *           example: "Lunch at Zomato"
 *         date:
 *           type: string
 *           format: date-time
 *           example: "2025-03-15T12:00:00.000Z"
 *         confirmed:
 *           type: boolean
 *           description: >
 *             Set to true on a re-submission when the API returned
 *             requiresConfirmation:true (investment reserve warning).
 *           example: false
 */

// ─── Schema ───────────────────────────────────────────────────────────────────

const ALL_CATEGORIES = Object.values(CONSTANTS.ENUM.TRANSACTION_CATEGORIES);

const TransactionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: CONSTANTS.COLLECTIONS.USER_COLLECTION,
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: Object.values(CONSTANTS.ENUM.TRANSACTION_TYPES),  // ['credit','debit']
      required: true,
    },
    category: {
      type: String,
      enum: ALL_CATEGORIES,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0.01, 'Amount must be greater than 0'],
    },
    description: { type: String, trim: true, default: '' },
    date:        { type: Date, default: Date.now },
    isDeleted:   { type: Boolean, default: false },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

TransactionSchema.index({ userId: 1, date: -1 });
TransactionSchema.index({ userId: 1, type: 1 });
TransactionSchema.index({ userId: 1, category: 1 });

TransactionSchema.set('toObject', { virtuals: true });
TransactionSchema.set('toJSON',   { virtuals: true });

// ─── Model ────────────────────────────────────────────────────────────────────

const TransactionModel = mongoose.model(
  CONSTANTS.COLLECTIONS.TRANSACTION_COLLECTION,
  TransactionSchema,
);

// ─── Dynamic Model Registry ───────────────────────────────────────────────────

const outcome = findJsonInJsonArray(
  config.DYNAMIC_MODELS,
  CONSTANTS.COLLECTIONS.TRANSACTION_COLLECTION,
  'name',
);

if (!outcome) {
  const obj = {};
  addJson(obj, 'name',  CONSTANTS.COLLECTIONS.TRANSACTION_COLLECTION);
  addJson(obj, 'model', TransactionModel);
  config.DYNAMIC_MODELS.push(obj);
}

// ─── Data Access Functions ────────────────────────────────────────────────────

const findById = async (id) => {
  try {
    return await TransactionModel.findById(id);
  } catch (error) {
    throw new Error(`Error finding transaction by ID: ${error.message}`);
  }
};

const createTransaction = (txnObj, cb) => {
  const txn = new TransactionModel(txnObj);
  txn
    .save()
    .then((result) => cb(null, result))
    .catch((error) => cb(error, null));
};

const findByUser = async (userId, filters = {}, sort = { date: -1 }) => {
  try {
    const query = { userId, isDeleted: false };

    if (filters.type)     query.type     = filters.type;
    if (filters.category) query.category = filters.category;

    if (filters.month) {
      const [year, month] = filters.month.split('-').map(Number);
      query.date = {
        $gte: new Date(year, month - 1, 1),
        $lt:  new Date(year, month, 1),
      };
    } else if (filters.startDate || filters.endDate) {
      query.date = {};
      if (filters.startDate) query.date.$gte = new Date(filters.startDate);
      if (filters.endDate)   query.date.$lte = new Date(filters.endDate);
    }

    return await TransactionModel.find(query).sort(sort);
  } catch (error) {
    throw new Error(`Error finding transactions: ${error.message}`);
  }
};

const updateTransaction = async (id, updates) => {
  try {
    return await TransactionModel.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true },
    );
  } catch (error) {
    throw new Error(`Error updating transaction: ${error.message}`);
  }
};

const softDeleteTransaction = async (id) => {
  try {
    return await TransactionModel.findByIdAndUpdate(
      id,
      { $set: { isDeleted: true } },
      { new: true },
    );
  } catch (error) {
    throw new Error(`Error deleting transaction: ${error.message}`);
  }
};

// ─── Enum Exports ─────────────────────────────────────────────────────────────

const VALID_TYPES        = Object.values(CONSTANTS.ENUM.TRANSACTION_TYPES);       // ['credit','debit']
const VALID_CATEGORIES   = ALL_CATEGORIES;
const CREDIT_CATEGORIES  = Object.values(CONSTANTS.ENUM.CREDIT_CATEGORIES);
const DEBIT_CATEGORIES   = Object.values(CONSTANTS.ENUM.DEBIT_CATEGORIES);

module.exports = {
  TransactionModel,
  findById,
  createTransaction,
  findByUser,
  updateTransaction,
  softDeleteTransaction,
  VALID_TYPES,
  VALID_CATEGORIES,
  CREDIT_CATEGORIES,
  DEBIT_CATEGORIES,
};
