const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { findByEmail, findById, findAllUsers, createUser, updateUser } = require('../models/userModel');
const { ConflictError, NotFoundError, UnauthorizedError, ValidationError } = require('../utils/errors');
const { CONSTANTS } = require('../config/constants');

/**
 * Register a new user. Validates input, checks for duplicates, hashes password.
 * @returns {{ user: object, token: string }}
 */
async function registerUser({ name, email, password, phone, countryCode, gender, preferences }) {
  // Duplicate email check
  const existing = await findByEmail(email);
  if (existing) throw new ConflictError('An account with this email already exists');

  const hashedPassword = await bcrypt.hash(password, 10);

  const userPayload = {
    name: name.trim(),
    email: email.toLowerCase(),
    password: hashedPassword,
    phone: phone.trim(),
    countryCode: countryCode ? String(countryCode).trim() : undefined,
    gender: gender ? gender.toUpperCase() : undefined,
    preferences,
    role: CONSTANTS.ENUM.ROLES.USER, // role is always set internally
  };

  return new Promise((resolve, reject) => {
    createUser(userPayload, (err, newUser) => {
      if (err) {
        if (err.message && err.message.includes('E11000')) {
          return reject(new ConflictError('An account with this email already exists'));
        }
        return reject(err);
      }
      const token = generateToken(newUser);
      resolve({ user: toPublicUser(newUser), token });
    });
  });
}

/**
 * Authenticate a user by email + password and return a JWT.
 * @returns {{ user: object, token: string }}
 */
async function loginUser({ email, password }) {
  // findByEmail returns the full doc including password (needed for comparison)
  const user = await findByEmail(email);
  if (!user) throw new UnauthorizedError('Invalid email or password');

  if (!user.isEnabled) {
    throw new UnauthorizedError('Your account has been disabled. Please contact support.');
  }

  const match = await bcrypt.compare(password, user.password);
  if (!match) throw new UnauthorizedError('Invalid email or password');

  const token = generateToken(user);
  return { user: toPublicUser(user), token };
}

/**
 * Get a user's public profile by ID.
 * @param {string} id
 * @returns {Promise<object>}
 */
async function getUserById(id) {
  const user = await findById(id);
  if (!user || user.isDeleted) throw new NotFoundError('User');
  return toPublicUser(user);
}

/**
 * Get all users with optional pagination and search.
 * Excludes the requesting user from results.
 * @param {object} options
 * @param {string} [options.excludeId]   — ID of requesting user to exclude
 * @param {number} [options.page=1]
 * @param {number} [options.limit=20]
 * @param {string} [options.search]      — optional name/email search term
 * @param {boolean} [options.isEnabled]  — filter by active status
 * @returns {Promise<{ users: object[], totalCount: number }>}
 */
async function getAllUsers({ excludeId, page = 1, limit = 20, search, isEnabled } = {}) {
  const filter = {};

  if (excludeId) {
    const { Types } = require('mongoose');
    if (Types.ObjectId.isValid(excludeId)) {
      filter._id = { $ne: new Types.ObjectId(String(excludeId)) };
    }
  }

  if (isEnabled !== undefined) {
    filter.isEnabled = isEnabled;
  }

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const skip = (page - 1) * limit;
  return findAllUsers(filter, { skip, limit, sort: { createdAt: -1 } });
}

/**
 * Update a user's own profile fields (name, phone, countryCode, gender).
 * Email and role updates are not permitted here.
 * @param {string} id
 * @param {object} updates
 * @returns {Promise<object>}
 */
async function updateUserProfile(id, updates) {
  const user = await findById(id);
  if (!user || user.isDeleted) throw new NotFoundError('User');

  // Strip fields that must not be updated via this service method
  const { email: _e, role: _r, password: _p, isDeleted: _d, ...safeUpdates } = updates;

  // Validate name if provided
  if (safeUpdates.name !== undefined) {
    const nameRegex = /^[A-Za-z. ]+$/;
    const trimmed = safeUpdates.name.trim();
    if (!trimmed || trimmed.length < 2 || !nameRegex.test(trimmed)) {
      throw new ValidationError('"name" must be at least 2 characters and contain only letters, spaces, and dots');
    }
    safeUpdates.name = trimmed;
  }

  // Validate phone if provided
  if (safeUpdates.phone !== undefined) {
    const phoneRegex = /^\+?[\d\s\-().]{7,15}$/;
    const trimmed = safeUpdates.phone.trim();
    if (!phoneRegex.test(trimmed)) {
      throw new ValidationError('"phone" must be a valid phone number');
    }
    safeUpdates.phone = trimmed;
  }

  // Validate countryCode if provided
  if (safeUpdates.countryCode !== undefined) {
    if (!/^\d{1,4}$/.test(String(safeUpdates.countryCode).trim())) {
      throw new ValidationError('"countryCode" must be a numeric country dialling code (1–4 digits)');
    }
    safeUpdates.countryCode = String(safeUpdates.countryCode).trim();
  }

  // Validate gender if provided
  if (safeUpdates.gender !== undefined) {
    const upper = safeUpdates.gender.toUpperCase();
    const allowed = Object.values(CONSTANTS.ENUM.GENDER);
    if (!allowed.includes(upper)) {
      throw new ValidationError(`"gender" must be one of: ${allowed.join(', ')}`);
    }
    safeUpdates.gender = upper;
  }

  const updated = await updateUser(id, safeUpdates);
  if (!updated) throw new NotFoundError('User');
  return toPublicUser(updated);
}

/**
 * Update user preferences (currency, monthlyBudget, savingsTarget).
 * @param {string} id
 * @param {object} preferences
 * @returns {Promise<object>}
 */
async function updatePreferences(id, preferences) {
  const user = await findById(id);
  if (!user || user.isDeleted) throw new NotFoundError('User');

  const merged = {
    ...(user.preferences?.toObject?.() ?? user.preferences ?? {}),
    ...preferences,
  };

  const updated = await updateUser(id, { preferences: merged });
  if (!updated) throw new NotFoundError('User');
  return toPublicUser(updated);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function generateToken(user) {
  return jwt.sign(
    { id: user._id || user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' },
  );
}

function toPublicUser(user) {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.password;
  delete obj.isDeleted;
  return obj;
}

module.exports = {
  registerUser,
  loginUser,
  getUserById,
  getAllUsers,
  updateUserProfile,
  updatePreferences,
};
