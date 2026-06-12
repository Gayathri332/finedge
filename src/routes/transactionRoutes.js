/**
 * transactionRoutes.js  (UPDATED)
 *
 * Changes:
 *  - Added GET /transactions/categories?type=credit|debit  (dropdown helper)
 *  - Updated all Swagger docs to reflect credit/debit types and split categories
 */

const express = require('express');
const router = express.Router();

const transactionController = require('../controllers/transactionController');
const authenticate = require('../middleware/authenticate');
const {
  validateTransaction,
  validateTransactionUpdate,
  validateTransactionQuery,
} = require('../middleware/validator');

/**
 * @swagger
 * tags:
 *   - name: Transactions
 *     description: >
 *       Credit and Debit transaction management.
 *       **Credit** = money coming IN (salary, trading profit, refund…).
 *       **Debit** = money going OUT (food, shopping, rent…).
 */

router.use(authenticate);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /transactions/categories:
 *   get:
 *     summary: Get allowed categories for a transaction type
 *     description: >
 *       Returns the list of valid categories for either **credit** or **debit**.
 *       Use this to populate the category dropdown on the front-end after the
 *       user selects Credit or Debit.
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: type
 *         required: true
 *         schema:
 *           type: string
 *           enum: [credit, debit]
 *         description: The transaction type whose categories you want
 *     responses:
 *       200:
 *         description: Category list for the given type
 *         content:
 *           application/json:
 *             examples:
 *               credit:
 *                 summary: Credit categories
 *                 value:
 *                   status: success
 *                   data:
 *                     type: credit
 *                     categories: [salary, freelance, trading, investment, business, refund, gift, other_credit]
 *               debit:
 *                 summary: Debit categories
 *                 value:
 *                   status: success
 *                   data:
 *                     type: debit
 *                     categories: [food, transport, entertainment, utilities, health, education, shopping, rent, investment_out, other_debit]
 *       400:
 *         description: Missing or invalid type param
 */
router.get('/categories', transactionController.getCategories);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /transactions:
 *   post:
 *     summary: Add a credit or debit transaction
 *     description: >
 *       **type** field works like a dropdown with two options:
 *
 *       - **credit** — money coming IN. Choose from: salary, freelance, trading,
 *         investment, business, refund, gift, other_credit.
 *         Every credit transaction **adds** to your running balance.
 *
 *       - **debit** — money going OUT. Choose from: food, transport,
 *         entertainment, utilities, health, education, shopping, rent,
 *         investment_out, other_debit.
 *         Every debit transaction **subtracts** from your running balance.
 *
 *       `category` is optional — if you include a `description` the API will
 *       auto-infer the category from keywords (e.g. "Zerodha trading profit" →
 *       type: credit, category: trading).
 *
 *       If the debit would consume your investment reserve, the API returns
 *       `requiresConfirmation: true`. Re-submit with `"confirmed": true` to
 *       proceed.
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/TransactionInput'
 *           examples:
 *             salary:
 *               summary: Credit — monthly salary
 *               value:
 *                 type: credit
 *                 category: salary
 *                 amount: 75000
 *                 description: March salary credited
 *                 date: "2025-03-01T09:00:00.000Z"
 *             trading:
 *               summary: Credit — trading profit
 *               value:
 *                 type: credit
 *                 category: trading
 *                 amount: 5000
 *                 description: Zerodha intraday profit
 *                 date: "2025-03-10T15:30:00.000Z"
 *             refund:
 *               summary: Credit — Amazon refund
 *               value:
 *                 type: credit
 *                 amount: 1299
 *                 description: Amazon refund for returned headphones
 *             food_debit:
 *               summary: Debit — food expense
 *               value:
 *                 type: debit
 *                 category: food
 *                 amount: 450
 *                 description: Lunch at Zomato
 *                 date: "2025-03-15T12:00:00.000Z"
 *             shopping_debit:
 *               summary: Debit — shopping
 *               value:
 *                 type: debit
 *                 category: shopping
 *                 amount: 2999
 *                 description: Myntra shoes
 *             autocat:
 *               summary: Auto-categorize from description
 *               value:
 *                 type: debit
 *                 amount: 199
 *                 description: Netflix subscription
 *             confirmed:
 *               summary: Re-submit after savings warning
 *               value:
 *                 type: debit
 *                 category: shopping
 *                 amount: 3000
 *                 confirmed: true
 *     responses:
 *       201:
 *         description: Transaction saved
 *         content:
 *           application/json:
 *             example:
 *               status: success
 *               data:
 *                 transaction:
 *                   _id: "6612..."
 *                   type: debit
 *                   category: food
 *                   amount: 450
 *                 runningBalance:
 *                   totalCredit: 75000
 *                   totalDebit: 450
 *                   balance: 74550
 *       200:
 *         description: Savings warning — confirmation required
 *         content:
 *           application/json:
 *             example:
 *               status: warning
 *               requiresConfirmation: true
 *               message: "This transaction will use ₹1,000 of your ₹10,000 investment reserve. Are you sure?"
 *               warning:
 *                 code: SAVINGS_AT_RISK
 *                 spendableLimit: 40000
 *                 projectedExpenses: 41000
 *                 shortfall: 1000
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 */
router.post('/', validateTransaction, transactionController.addTransaction);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /transactions:
 *   get:
 *     summary: Fetch all transactions
 *     description: >
 *       Returns all credit and debit transactions for the logged-in user.
 *       Response also includes `runningBalance` (all-time) and
 *       `currentMonthSummary` so the front-end can show live balance without
 *       a separate call.
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum: [credit, debit]
 *         description: Filter by credit or debit
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *           example: food
 *       - in: query
 *         name: month
 *         schema:
 *           type: string
 *           example: "2025-03"
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *           example: "2025-03-01"
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *           example: "2025-03-31"
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [date, amount, createdAt]
 *           default: date
 *       - in: query
 *         name: order
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: desc
 *     responses:
 *       200:
 *         description: List of transactions with balance snapshot
 *         content:
 *           application/json:
 *             example:
 *               status: success
 *               data:
 *                 count: 5
 *                 transactions: []
 *                 runningBalance:
 *                   totalCredit: 80000
 *                   totalDebit: 32500
 *                   balance: 47500
 *                 currentMonthSummary:
 *                   month: "2025-03"
 *                   credit: 80000
 *                   debit: 32500
 *                   balance: 47500
 */
router.get('/', validateTransactionQuery, transactionController.getTransactions);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /transactions/{id}:
 *   get:
 *     summary: View a single transaction
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Transaction document
 *       404:
 *         description: Not found
 */
router.get('/:id', transactionController.getTransactionById);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /transactions/{id}:
 *   patch:
 *     summary: Update a transaction
 *     description: >
 *       All fields optional. If you update `type`, the `category` must belong
 *       to the new type's allowed list.
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               type:
 *                 type: string
 *                 enum: [credit, debit]
 *               category:
 *                 type: string
 *               amount:
 *                 type: number
 *               description:
 *                 type: string
 *               date:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       200:
 *         description: Updated transaction + fresh runningBalance
 *       400:
 *         description: Validation error
 *       404:
 *         description: Not found
 */
router.patch('/:id', validateTransactionUpdate, transactionController.updateTransaction);

// ─────────────────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /transactions/{id}:
 *   delete:
 *     summary: Delete (soft-delete) a transaction
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Deleted — returns updated runningBalance
 *       404:
 *         description: Not found
 */
router.delete('/:id', transactionController.deleteTransaction);

module.exports = router;
