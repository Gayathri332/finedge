require('dotenv').config();

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const logger = require('./middleware/logger');
const errorHandler = require('./middleware/errorHandler');
const userRoutes = require('./routes/userRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const budgetRoutes = require('./routes/budgetRoutes');
const transactionController = require('./controllers/transactionController');
const authenticate = require('./middleware/authenticate');
const { DB } = require('./db/database');

const app = express();

// ─── Swagger / OpenAPI Setup ──────────────────────────────────────────────────

const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'FinEdge API',
      version: '1.0.0',
      description:
        'Personal Finance & Expense Tracker API. Register, log in, manage transactions, and view rich financial summaries.',
    },
    servers: [
      {
        url: `http://localhost:${process.env.PORT || 3000}`,
        description: 'Local development server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Paste the JWT token returned from /users/login or /users/register',
        },
      },
    },
    security: [],
  },
  // Scan all route, controller, model files for @swagger JSDoc comments
  apis: [
    './src/routes/*.js',
    './src/controllers/*.js',
    './src/models/*.js',
  ],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

// Serve Swagger UI at /api-docs
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customSiteTitle: 'FinEdge API Docs',
  swaggerOptions: {
    persistAuthorization: true, // keep the token after page refresh
  },
}));

// Also expose the raw OpenAPI JSON for tooling
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// ─── Global Middleware ────────────────────────────────────────────────────────

app.use(cors());
app.use(express.json());
app.use(logger);

// Rate limiter — applied globally (skipped in test env)
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: 'error', message: 'Too many requests. Please try again later.' },
});
if (process.env.NODE_ENV !== 'test') { app.use(limiter); }

// ─── Routes ───────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Health check
 *     description: Verify the server is running.
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Server is healthy
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: success
 *                 message:
 *                   type: string
 *                   example: FinEdge API is running
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                 environment:
 *                   type: string
 *                   example: development
 */
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'FinEdge API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

app.use('/users', userRoutes);
app.use('/transactions', transactionRoutes);
app.use('/budget', budgetRoutes);

/**
 * @swagger
 * /summary:
 *   get:
 *     summary: Financial summary
 *     description: >
 *       Returns total income, expenses, balance, monthly trends, category
 *       breakdown, and AI-powered saving tips. Results are cached for
 *       CACHE_TTL_MS milliseconds (default 60 s) per user per period.
 *     tags: [Summary]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: month
 *         schema:
 *           type: string
 *           example: "2025-03"
 *         description: Filter to a specific month in YYYY-MM format
 *     responses:
 *       200:
 *         description: Summary data
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: success
 *                 source:
 *                   type: string
 *                   enum: [computed, cache]
 *                 data:
 *                   type: object
 *                   properties:
 *                     period:
 *                       type: string
 *                       example: "2025-03"
 *                     summary:
 *                       type: object
 *                       properties:
 *                         totalIncome: { type: number }
 *                         totalExpenses: { type: number }
 *                         balance: { type: number }
 *                         transactionCount: { type: integer }
 *                     monthlyTrends:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           month: { type: string }
 *                           income: { type: number }
 *                           expenses: { type: number }
 *                           balance: { type: number }
 *                     categoryBreakdown:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           category: { type: string }
 *                           total: { type: number }
 *                           count: { type: integer }
 *                     savingTips:
 *                       type: array
 *                       items:
 *                         type: string
 *       401:
 *         description: Unauthorized — missing or invalid JWT
 */
app.get('/summary', authenticate, transactionController.getSummary);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// ─── Global Error Handler (must be last) ─────────────────────────────────────
app.use(errorHandler);

// ─── DB connect + server start ────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;

async function startServer() {
  const db = new DB();
  await db.connectWithRetry(process.env.MONGO_URI);

  app.listen(PORT, () => {
    console.log(`🚀 FinEdge API running on http://localhost:${PORT}`);
    console.log(`   Environment : ${process.env.NODE_ENV || 'development'}`);
    console.log(`   Health check: http://localhost:${PORT}/health`);
    console.log(`   Swagger UI  : http://localhost:${PORT}/api-docs`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = app;
module.exports.startServer = startServer;
