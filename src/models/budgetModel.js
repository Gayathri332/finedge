const { addJson, findJsonInJsonArray } = require('../utils/helper');
const { config } = require('../config/config');
const { CONSTANTS } = require('../config/constants');
const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * @swagger
 * components:
 *   schemas:
 *     Budget:
 *       type: object
 *       required:
 *         - userId
 *         - month
 *         - monthlyLimit
 *       properties:
 *         _id:
 *           type: string
 *           format: ObjectId
 *           example: "6512c5f3e4b09a12d8f42c01"
 *         userId:
 *           type: string
 *           format: ObjectId
 *           description: Reference to the owning user
 *           example: "6512c5f3e4b09a12d8f42b68"
 *         month:
 *           type: string
 *           description: Budget period in YYYY-MM format
 *           example: "2025-03"
 *         monthlyLimit:
 *           type: number
 *           description: Total spending limit for the month
 *           example: 50000
 *         savingsTarget:
 *           type: number
 *           description: Savings goal for the month
 *           example: 10000
 *         categoryLimits:
 *           type: array
 *           description: Optional per-category spending caps
 *           items:
 *             type: object
 *             properties:
 *               category:
 *                 type: string
 *                 example: "food"
 *               limit:
 *                 type: number
 *                 example: 8000
 *         isDeleted:
 *           type: boolean
 *           example: false
 *         createdAt:
 *           type: string
 *           format: date-time
 *           example: "2025-03-01T00:00:00.000Z"
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           example: "2025-03-01T00:00:00.000Z"
 */

// ─── Sub-schema for per-category limits ───────────────────────────────────────

const CategoryLimitSchema = new Schema(
  {
    category: {
      type: String,
      enum: Object.values(CONSTANTS.ENUM.TRANSACTION_CATEGORIES),
      required: true,
    },
    limit: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

// ─── Main Schema ──────────────────────────────────────────────────────────────

const BudgetSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: CONSTANTS.COLLECTIONS.USER_COLLECTION,
      required: true,
      index: true,
    },
    month: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}$/, 'month must be in YYYY-MM format'],
    },
    monthlyLimit:   { type: Number, required: true, min: 0 },
    savingsTarget:  { type: Number, default: 0, min: 0 },
    categoryLimits: { type: [CategoryLimitSchema], default: [] },
    isDeleted:      { type: Boolean, default: false },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// One budget per user per month
BudgetSchema.index({ userId: 1, month: 1 }, { unique: true });

BudgetSchema.set('toObject', { virtuals: true });
BudgetSchema.set('toJSON',   { virtuals: true });

// ─── Model ────────────────────────────────────────────────────────────────────

const BudgetModel = mongoose.model(
  CONSTANTS.COLLECTIONS.BUDGET_COLLECTION,
  BudgetSchema,
);

// ─── Dynamic Model Registry ───────────────────────────────────────────────────

const outcome = findJsonInJsonArray(
  config.DYNAMIC_MODELS,
  CONSTANTS.COLLECTIONS.BUDGET_COLLECTION,
  'name',
);

if (!outcome) {
  const obj = {};
  addJson(obj, 'name',  CONSTANTS.COLLECTIONS.BUDGET_COLLECTION);
  addJson(obj, 'model', BudgetModel);
  config.DYNAMIC_MODELS.push(obj);
}

// ─── Data Access Functions ────────────────────────────────────────────────────

/**
 * Find a budget by its MongoDB ObjectId.
 * @param {string} id
 * @returns {Promise<object | null>}
 */
const findById = async (id) => {
  try {
    return await BudgetModel.findById(id);
  } catch (error) {
    throw new Error(`Error finding budget by ID: ${error.message}`);
  }
};

/**
 * Find a user's budget for a specific month.
 * @param {string} userId
 * @param {string} month  - "YYYY-MM"
 * @returns {Promise<object | null>}
 */
const findByUserAndMonth = async (userId, month) => {
  try {
    return await BudgetModel.findOne({ userId, month, isDeleted: false });
  } catch (error) {
    throw new Error(`Error finding budget: ${error.message}`);
  }
};

/**
 * Create and persist a new budget document.
 * @param {object} budgetObj
 * @param {(error: Error|null, result: object|null) => void} cb
 */
const createBudget = (budgetObj, cb) => {
  const budget = new BudgetModel(budgetObj);
  budget
    .save()
    .then((result) => cb(null, result))
    .catch((error) => cb(error, null));
};

/**
 * Update a budget by ID.
 * @param {string} id
 * @param {object} updates
 * @returns {Promise<object | null>}
 */
const updateBudget = async (id, updates) => {
  try {
    return await BudgetModel.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true },
    );
  } catch (error) {
    throw new Error(`Error updating budget: ${error.message}`);
  }
};

module.exports = {
  BudgetModel,
  findById,
  findByUserAndMonth,
  createBudget,
  updateBudget,
};
