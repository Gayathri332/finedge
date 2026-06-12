const { addJson, findJsonInJsonArray } = require('../utils/helper');
const { config } = require('../config/config');
const { CONSTANTS } = require('../config/constants');
const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * @swagger
 * components:
 *   schemas:
 *     User:
 *       type: object
 *       required:
 *         - name
 *         - email
 *         - phone
 *         - role
 *       properties:
 *         _id:
 *           type: string
 *           format: ObjectId
 *         name:
 *           type: string
 *           example: "Gayathri Kumar"
 *         email:
 *           type: string
 *           example: "gayathri@example.com"
 *         password:
 *           type: string
 *           description: Bcrypt hashed password (never returned in responses)
 *         role:
 *           type: string
 *           enum: ["ADMIN", "USER"]
 *           example: "USER"
 *         phone:
 *           type: string
 *           example: "9876543210"
 *         countryCode:
 *           type: string
 *           example: "91"
 *         gender:
 *           type: string
 *           enum: ["MALE", "FEMALE"]
 *           example: "FEMALE"
 *         preferences:
 *           type: object
 *           properties:
 *             currency:
 *               type: string
 *               enum: ["INR", "USD", "EUR", "GBP"]
 *             monthlyBudget:
 *               type: number
 *             savingsTarget:
 *               type: number
 *         isEnabled:
 *           type: boolean
 *           example: true
 *         isDeleted:
 *           type: boolean
 *           example: false
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 */

// ─── Schema ───────────────────────────────────────────────────────────────────

const PreferencesSchema = new Schema(
  {
    currency: {
      type: String,
      enum: Object.values(CONSTANTS.ENUM.CURRENCY),
      default: CONSTANTS.ENUM.CURRENCY.INR,
    },
    monthlyBudget: { type: Number, default: 0, min: 0 },
    savingsTarget:  { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const UserSchema = new Schema(
  {
    name:        { type: String, required: true, trim: true },
    email:       { type: String, required: true, unique: true, lowercase: true, trim: true },
    password:    { type: String },
    role:        { type: String, enum: Object.values(CONSTANTS.ENUM.ROLES), required: true, default: CONSTANTS.ENUM.ROLES.USER },
    phone:       { type: String, required: true, trim: true },
    countryCode: { type: String, trim: true },
    gender:      { type: String, enum: Object.values(CONSTANTS.ENUM.GENDER) },
    preferences: { type: PreferencesSchema, default: () => ({}) },
    isEnabled:   { type: Boolean, default: true },
    isDeleted:   { type: Boolean, default: false },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

UserSchema.set('toObject', { virtuals: true });
UserSchema.set('toJSON',   { virtuals: true });

// ─── Model ────────────────────────────────────────────────────────────────────

const UserModel = mongoose.model(CONSTANTS.COLLECTIONS.USER_COLLECTION, UserSchema);

// ─── Dynamic Model Registry ───────────────────────────────────────────────────

const outcome = findJsonInJsonArray(
  config.DYNAMIC_MODELS,
  CONSTANTS.COLLECTIONS.USER_COLLECTION,
  'name',
);

if (!outcome) {
  const obj = {};
  addJson(obj, 'name',  CONSTANTS.COLLECTIONS.USER_COLLECTION);
  addJson(obj, 'model', UserModel);
  config.DYNAMIC_MODELS.push(obj);
}

// ─── Data Access Functions ────────────────────────────────────────────────────

/**
 * Find a user by MongoDB ObjectId.
 * @param {string} id
 * @param {boolean} [includePassword=false] — set true for internal auth checks
 * @returns {Promise<object | null>}
 */
const findById = async (id, includePassword = false) => {
  try {
    const query = UserModel.findById(id);
    if (!includePassword) query.select('-password');
    return await query;
  } catch (error) {
    throw new Error(`Error finding user by ID: ${error.message}`);
  }
};

/**
 * Find a user by email address.
 * Returns the full document including password (needed for login comparison).
 * @param {string} email
 * @returns {Promise<object | null>}
 */
const findByEmail = async (email) => {
  try {
    return await UserModel.findOne({ email: email.toLowerCase(), isDeleted: false });
  } catch (error) {
    throw new Error(`Error finding user by email: ${error.message}`);
  }
};

/**
 * Find all users (excluding the requesting user, deleted, and sensitive fields).
 * @param {object} filter  — MongoDB filter object
 * @param {object} options — { skip, limit, sort }
 * @returns {Promise<{ users: object[], totalCount: number }>}
 */
const findAllUsers = async (filter = {}, options = {}) => {
  try {
    const query = { isDeleted: false, ...filter };
    const totalCount = await UserModel.countDocuments(query);
    const users = await UserModel
      .find(query)
      .select('-password -isDeleted')
      .skip(options.skip || 0)
      .limit(options.limit || 0)
      .sort(options.sort || { createdAt: -1 });
    return { users, totalCount };
  } catch (error) {
    throw new Error(`Error fetching users: ${error.message}`);
  }
};

/**
 * Create and persist a new user document.
 * Uses callback style to mirror the reference pattern.
 * @param {object} userObj
 * @param {(error: Error|null, result: object|null) => void} cb
 */
const createUser = (userObj, cb) => {
  const user = new UserModel(userObj);
  user
    .save()
    .then((result) => cb(null, result))
    .catch((error) => cb(error, null));
};

/**
 * Update a user document by ID and return the updated doc.
 * @param {string} id
 * @param {object} updates
 * @returns {Promise<object | null>}
 */
const updateUser = async (id, updates) => {
  try {
    return await UserModel.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true },
    ).select('-password -isDeleted');
  } catch (error) {
    throw new Error(`Error updating user: ${error.message}`);
  }
};

module.exports = {
  UserModel,
  findById,
  findByEmail,
  findAllUsers,
  createUser,
  updateUser,
};
