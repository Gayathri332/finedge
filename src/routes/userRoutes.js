const express = require('express');
const router = express.Router();

const userController = require('../controllers/userController');
const authenticate = require('../middleware/authenticate');
const { checkAdminRole } = require('../middleware/checkRoles');
const {
  validateUserRegistration,
  validateUserLogin,
  validateUserUpdate,
  validatePreferencesUpdate,
} = require('../middleware/validator');

/**
 * @swagger
 * tags:
 *   - name: Users
 *     description: User registration, login, and profile management
 */

/**
 * @swagger
 * /users/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Users]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password, phone]
 *             properties:
 *               name:
 *                 type: string
 *                 example: Priya Sharma
 *               email:
 *                 type: string
 *                 format: email
 *                 example: priya@example.com
 *               password:
 *                 type: string
 *                 example: MyPass@123
 *               phone:
 *                 type: string
 *                 example: "9876543210"
 *               countryCode:
 *                 type: string
 *                 example: "91"
 *               gender:
 *                 type: string
 *                 enum: [MALE, FEMALE]
 *                 example: FEMALE
 *     responses:
 *       201:
 *         description: User registered — returns JWT + public profile
 *       400:
 *         description: Validation error
 *       409:
 *         description: Email already registered
 */
router.post('/register', validateUserRegistration, userController.register);

/**
 * @swagger
 * /users/login:
 *   post:
 *     summary: Login and receive a JWT
 *     tags: [Users]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: priya@example.com
 *               password:
 *                 type: string
 *                 example: MyPass@123
 *     responses:
 *       200:
 *         description: Login successful — returns JWT + public profile
 *       401:
 *         description: Invalid email or password
 */
router.post('/login', validateUserLogin, userController.login);

/**
 * @swagger
 * /users/me:
 *   get:
 *     summary: Get my profile
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User profile
 *       401:
 *         description: Unauthorized
 */
router.get('/me', authenticate, userController.getProfile);

/**
 * @swagger
 * /users/me:
 *   patch:
 *     summary: Update my profile (name, phone, countryCode, gender)
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 example: Priya S.
 *               phone:
 *                 type: string
 *                 example: "9123456789"
 *               countryCode:
 *                 type: string
 *                 example: "91"
 *               gender:
 *                 type: string
 *                 enum: [MALE, FEMALE]
 *     responses:
 *       200:
 *         description: Updated profile
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 */
router.patch('/me', authenticate, validateUserUpdate, userController.updateProfile);

/**
 * @swagger
 * /users/me/preferences:
 *   patch:
 *     summary: Update my financial preferences
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               currency:
 *                 type: string
 *                 enum: [INR, USD, EUR, GBP]
 *                 example: INR
 *               monthlyBudget:
 *                 type: number
 *                 example: 50000
 *               savingsTarget:
 *                 type: number
 *                 example: 10000
 *     responses:
 *       200:
 *         description: Updated preferences
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 */
router.patch('/me/preferences', authenticate, validatePreferencesUpdate, userController.updatePreferences);

/**
 * @swagger
 * /users:
 *   get:
 *     summary: "[Admin] List all users"
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, example: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, example: 20 }
 *       - in: query
 *         name: search
 *         schema: { type: string, example: priya }
 *       - in: query
 *         name: isEnabled
 *         schema: { type: boolean, example: true }
 *     responses:
 *       200:
 *         description: Paginated user list
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Admin only
 */
router.get('/', authenticate, checkAdminRole, userController.getAllUsers);

/**
 * @swagger
 * /users/{id}:
 *   get:
 *     summary: "[Admin] Get a user by ID"
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: MongoDB ObjectId of the user
 *     responses:
 *       200:
 *         description: User document
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Admin only
 *       404:
 *         description: User not found
 */
router.get('/:id', authenticate, checkAdminRole, userController.getOne);

module.exports = router;
