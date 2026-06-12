/**
 * HTTP request logger middleware.
 * Logs method, path, status code, and response time for every request.
 */
function logger(req, res, next) {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const { method, originalUrl } = req;
    const { statusCode } = res;
    const timestamp = new Date().toISOString();

    console.log(`[${timestamp}] ${method} ${originalUrl} → ${statusCode} (${duration}ms)`);
  });

  next();
}

module.exports = logger;
