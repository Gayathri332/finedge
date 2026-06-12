/**
 * budgetController.js
 *
 * Handles all HTTP concerns for budget endpoints.
 * Delegates all business logic to budgetService.
 */

const budgetService = require('../services/budgetService');

/**
 * POST /budget
 * Create or overwrite the budget for a given month.
 *
 * Body:
 *   month          string   "YYYY-MM"  (optional, defaults to current month)
 *   monthlyLimit   number   required   total spending cap for the month
 *   savingsTarget  number   optional   amount to reserve (investment / savings)
 *   categoryLimits array    optional   [{ category, limit }]
 */
async function setBudget(req, res, next) {
  try {
    const budget = await budgetService.setBudget(req.user.id, req.body);
    res.status(201).json({
      status: 'success',
      message: 'Budget saved successfully',
      data: { budget },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /budget
 * Return the full live budget status for the current (or queried) month.
 *
 * Query param:  month  "YYYY-MM"  (optional, defaults to current month)
 */
async function getBudgetStatus(req, res, next) {
  try {
    const status = await budgetService.getBudgetStatus(req.user.id, req.query.month);
    res.status(200).json({ status: 'success', data: status });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /budget/all
 * Return all budget documents for the authenticated user (all months).
 */
async function listBudgets(req, res, next) {
  try {
    const budgets = await budgetService.listBudgets(req.user.id);
    res.status(200).json({
      status: 'success',
      data: { count: budgets.length, budgets },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /budget/:id
 * Soft-delete a budget document by ID.
 */
async function deleteBudget(req, res, next) {
  try {
    await budgetService.deleteBudget(req.user.id, req.params.id);
    res.status(200).json({ status: 'success', message: 'Budget deleted' });
  } catch (err) {
    next(err);
  }
}

module.exports = { setBudget, getBudgetStatus, listBudgets, deleteBudget };
