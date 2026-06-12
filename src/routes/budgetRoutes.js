/**
 * budgetRoutes.js
 *
 * Mount at /budget in app.js:
 *   const budgetRoutes = require('./routes/budgetRoutes');
 *   app.use('/budget', budgetRoutes);
 */

const express = require('express');
const router = express.Router();

const budgetController = require('../controllers/budgetController');
const authenticate = require('../middleware/authenticate');
const { validateBudget } = require('../middleware/validator');

// All budget routes require authentication
router.use(authenticate);

/**
 * @swagger
 * tags:
 *   - name: Budget
 *     description: Monthly budget management and investment reserve tracking
 */

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /budget:
 *   post:
 *     summary: Create or update the budget for a month
 *     description: >
 *       Sets a monthly spending limit and an investment / savings reserve for the
 *       authenticated user. If a budget for the given month already exists it is
 *       overwritten. The `savingsTarget` is the amount you want to **protect** —
 *       the system will warn you whenever a transaction would eat into it.
 *     tags: [Budget]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - monthlyLimit
 *             properties:
 *               month:
 *                 type: string
 *                 pattern: '^\d{4}-\d{2}$'
 *                 example: "2025-03"
 *                 description: Budget month in YYYY-MM format (defaults to current month)
 *               monthlyLimit:
 *                 type: number
 *                 example: 50000
 *                 description: Maximum total spending allowed this month
 *               savingsTarget:
 *                 type: number
 *                 example: 10000
 *                 description: >
 *                   Amount to keep aside for investment / savings.
 *                   Effective spendable = monthlyLimit − savingsTarget.
 *                   The transaction API will warn before this is consumed.
 *               categoryLimits:
 *                 type: array
 *                 description: Optional per-category spending caps
 *                 items:
 *                   type: object
 *                   required: [category, limit]
 *                   properties:
 *                     category:
 *                       type: string
 *                       example: "food"
 *                     limit:
 *                       type: number
 *                       example: 8000
 *     responses:
 *       201:
 *         description: Budget saved
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BudgetResponse'
 *             example:
 *               status: success
 *               message: Budget saved successfully
 *               data:
 *                 budget:
 *                   _id: "6612c5f3e4b09a12d8f42c01"
 *                   userId: "6612c5f3e4b09a12d8f42b68"
 *                   month: "2025-03"
 *                   monthlyLimit: 50000
 *                   savingsTarget: 10000
 *                   categoryLimits:
 *                     - category: food
 *                       limit: 8000
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 */
router.post('/', validateBudget, budgetController.setBudget);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /budget:
 *   get:
 *     summary: Get live budget status for a month
 *     description: >
 *       Returns the stored budget combined with **live transaction totals** for the
 *       requested month. Includes income earned, total expenses, remaining spendable
 *       budget, investment reserve health, and per-category breakdowns.
 *
 *       **savingsStatus** values:
 *       - `on_track`  — expenses are within the spendable limit
 *       - `at_risk`   — expenses have consumed the spendable budget and are now
 *                       eating into the investment reserve
 *       - `exceeded`  — the full monthly limit (including reserve) is consumed
 *     tags: [Budget]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: month
 *         schema:
 *           type: string
 *           example: "2025-03"
 *         description: YYYY-MM month to check (defaults to current month)
 *     responses:
 *       200:
 *         description: Budget status
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BudgetStatusResponse'
 *             example:
 *               status: success
 *               data:
 *                 month: "2025-03"
 *                 monthlyLimit: 50000
 *                 savingsTarget: 10000
 *                 investmentReserve: 10000
 *                 spendableLimit: 40000
 *                 totalIncome: 80000
 *                 totalExpenses: 38500
 *                 balance: 41500
 *                 remainingSpendable: 1500
 *                 savingsStatus: "at_risk"
 *                 warningMessage: "⚠️  You have used your full spendable budget. Any new expense will eat into your ₹10,000 investment reserve."
 *                 categoryLimits:
 *                   - category: food
 *                     limit: 8000
 *                 categoryStatus:
 *                   - category: food
 *                     spent: 7200
 *                     limit: 8000
 *                     remaining: 800
 *                     status: near_limit
 *       404:
 *         description: No budget found for this month
 *       401:
 *         description: Unauthorized
 */
router.get('/', budgetController.getBudgetStatus);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /budget/all:
 *   get:
 *     summary: List all budgets for the authenticated user
 *     description: Returns every budget document created by the logged-in user, newest first.
 *     tags: [Budget]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of budgets
 *         content:
 *           application/json:
 *             example:
 *               status: success
 *               data:
 *                 count: 2
 *                 budgets:
 *                   - month: "2025-03"
 *                     monthlyLimit: 50000
 *                     savingsTarget: 10000
 *                   - month: "2025-02"
 *                     monthlyLimit: 45000
 *                     savingsTarget: 8000
 *       401:
 *         description: Unauthorized
 */
router.get('/all', budgetController.listBudgets);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /budget/{id}:
 *   delete:
 *     summary: Delete a budget by ID
 *     tags: [Budget]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Budget document ID
 *     responses:
 *       200:
 *         description: Budget deleted
 *         content:
 *           application/json:
 *             example:
 *               status: success
 *               message: Budget deleted
 *       404:
 *         description: Budget not found
 *       401:
 *         description: Unauthorized
 */
router.delete('/:id', budgetController.deleteBudget);

module.exports = router;
