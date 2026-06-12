const { ForbiddenError } = require('../utils/errors');
const { CONSTANTS } = require('../config/constants');

/**
 * Middleware that restricts access to users with the ADMIN role.
 * Must be used after the `authenticate` middleware (which sets req.user).
 */
function checkAdminRole(req, res, next) {
  if (!req.user || req.user.role !== CONSTANTS.ENUM.ROLES.ADMIN) {
    return next(new ForbiddenError('Access denied. Admin privileges required.'));
  }
  next();
}

module.exports = { checkAdminRole };
