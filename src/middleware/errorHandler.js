const { AppError } = require('../utils/errors');

/**
 * Global error-handling middleware.
 * Must be registered LAST in Express (after all routes).
 *
 * - Operational errors (AppError subclasses) get their own status + message.
 * - Programming/unexpected errors get a generic 500 response so internal
 *   details are never leaked to clients.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Log the full error in development; keep it minimal in production.
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[ERROR] ${err.message}`, err.stack);
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      status: 'error',
      message: err.message,
    });
  }

  // JSON parse errors from Express body-parser
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid JSON in request body',
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ status: 'error', message: 'Invalid token' });
  }
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ status: 'error', message: 'Token has expired' });
  }

  // Unexpected errors — hide details from clients
  return res.status(500).json({
    status: 'error',
    message: 'Something went wrong. Please try again later.',
  });
}

module.exports = errorHandler;
