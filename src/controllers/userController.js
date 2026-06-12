const userService = require('../services/userService');

/**
 * POST /users/register
 * Create a new user account and return a JWT.
 */
async function register(req, res, next) {
  try {
    const { name, email, password, phone, countryCode, gender, preferences } = req.body;
    const result = await userService.registerUser({ name, email, password, phone, countryCode, gender, preferences });
    res.status(201).json({ status: 'success', data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /users/login
 * Authenticate and return a JWT.
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const result = await userService.loginUser({ email, password });
    res.status(200).json({ status: 'success', data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /users/me
 * Protected — returns the authenticated user's own profile.
 */
async function getProfile(req, res, next) {
  try {
    const user = await userService.getUserById(req.user.id);
    res.status(200).json({ status: 'success', data: { user } });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /users
 * Admin — returns all users with optional pagination and search.
 * Query params: page, limit, search, isEnabled
 */
async function getAllUsers(req, res, next) {
  try {
    const { page, limit, search, isEnabled } = req.query;

    const result = await userService.getAllUsers({
      excludeId: req.user.id,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      search: search || undefined,
      isEnabled: isEnabled !== undefined ? isEnabled === 'true' : undefined,
    });

    res.status(200).json({
      status: 'success',
      data: {
        totalCount: result.totalCount,
        users: result.users,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /users/:id
 * Admin — returns a single user by ID.
 */
async function getOne(req, res, next) {
  try {
    const user = await userService.getUserById(req.params.id);
    res.status(200).json({ status: 'success', data: { user } });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /users/me
 * Protected — update the authenticated user's own profile (name, phone, countryCode, gender).
 */
async function updateProfile(req, res, next) {
  try {
    const user = await userService.updateUserProfile(req.user.id, req.body);
    res.status(200).json({ status: 'success', data: { user } });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /users/me/preferences
 * Protected — update the authenticated user's financial preferences.
 */
async function updatePreferences(req, res, next) {
  try {
    const user = await userService.updatePreferences(req.user.id, req.body);
    res.status(200).json({ status: 'success', data: { user } });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, getProfile, getAllUsers, getOne, updateProfile, updatePreferences };
