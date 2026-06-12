# FinEdge – Personal Finance & Expense Tracker API

A production-ready RESTful API for personal finance management built with **Node.js**, **Express**, and **MongoDB**.  
Track credits and debits, set monthly budgets with investment guards, and get AI-powered saving tips — all secured with JWT authentication.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [MongoDB Setup](#mongodb-setup)
- [Installation & Configuration](#installation--configuration)
- [Running the Server](#running-the-server)
- [Swagger / API Docs](#swagger--api-docs)
- [API Reference](#api-reference)
- [Running Tests](#running-tests)
- [Bonus Features Implemented](#bonus-features-implemented)
- [Design Decisions](#design-decisions)

---

## Features

| Category | Details |
|---|---|
| **Auth** | JWT register & login, bcrypt password hashing, strong-password enforcement |
| **Transactions** | Full CRUD — credit & debit, soft-delete, running balance on every response |
| **Categories** | Split dropdowns — credit categories vs debit categories, cross-validated |
| **Filtering** | By type, category, date range, month, sortBy, order |
| **Summary** | Credit / debit totals, monthly trends, category breakdown, AI saving tips |
| **Budget** | Monthly budget with savings target, investment reserve guard, per-category limits |
| **Investment Guard** | Warns before saving when an expense would eat into savings target; requires `confirmed: true` to proceed |
| **AI Helper** | Keyword-based auto-categorisation (type + category inferred from description) |
| **Cache** | In-memory TTL cache on `/summary` — invalidated on every transaction write |
| **Validation** | Strict enum checks, type↔category cross-validation, custom error classes |
| **Middleware** | Request logger, rate limiter, CORS, global error handler, entryPoint/exitPoint lifecycle |
| **Dynamic Models** | Central model registry (`DYNAMIC_MODELS`) — controllers use `Dynamic.*` instead of importing models directly |
| **Swagger UI** | Interactive API docs at `/api-docs` |
| **Tests** | Jest + Supertest + MongoDB Memory Server — no real DB needed for tests |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 18+ |
| Framework | Express.js |
| Database | MongoDB via Mongoose |
| Auth | jsonwebtoken + bcryptjs |
| Validation | Custom middleware + validator.js |
| Testing | Jest + Supertest + mongodb-memory-server |
| API Docs | swagger-jsdoc + swagger-ui-express |
| Env config | dotenv |

---

## Project Structure

```
finedge/
├── src/
│   ├── app.js                         # Express app, Swagger setup, server entry
│   ├── config/
│   │   ├── config.js                  # App config + DYNAMIC_MODELS registry
│   │   ├── constants.js               # All enums, collection names, HTTP codes
│   │   └── errorCodes.js              # Centralised error code registry
│   ├── controllers/
│   │   ├── userController.js          # register, login, profile, update, admin list
│   │   ├── transactionController.js   # CRUD + running balance + budget preflight
│   │   └── budgetController.js        # set, status, list, delete budget
│   ├── services/
│   │   ├── userService.js             # Business logic for users
│   │   ├── transactionService.js      # Business logic for transactions
│   │   └── budgetService.js           # setBudget, getBudgetStatus, preflightCheck
│   ├── models/
│   │   ├── userModel.js               # Mongoose schema + data access functions
│   │   ├── transactionModel.js        # Mongoose schema + data access functions
│   │   └── budgetModel.js             # Mongoose schema + data access functions
│   ├── db/
│   │   ├── database.js                # DB class — connectWithRetry, connectionClose
│   │   └── dynamicModels.js           # Dynamic layer: findAwait, add, updateOne, aggregateGeneral
│   ├── middleware/
│   │   ├── authenticate.js            # JWT Bearer verification
│   │   ├── checkRoles.js              # Admin role guard
│   │   ├── entryPoint.js              # Attaches txId, initialises req.apiStatus
│   │   ├── exitPoint.js               # Reads req.apiStatus, sends final JSON response
│   │   ├── errorHandler.js            # Global error handler (last middleware)
│   │   ├── logger.js                  # HTTP request logger
│   │   └── validator.js               # All input validation middleware
│   ├── routes/
│   │   ├── userRoutes.js              # /users/* with full Swagger JSDoc
│   │   ├── transactionRoutes.js       # /transactions/* with full Swagger JSDoc
│   │   └── budgetRoutes.js            # /budget/* with full Swagger JSDoc
│   └── utils/
│       ├── analytics.js               # Pure functions: summary, trends, breakdown
│       ├── aiHelper.js                # Auto-categorize (type+category) + saving tips
│       ├── cache.js                   # In-memory TTL cache singleton
│       ├── errors.js                  # Custom error classes (AppError subclasses)
│       ├── fileStore.js               # fs/promises helpers for JSON file persistence
│       └── helper.js                  # addJson, findJsonInJsonArray, buildResponse
├── __tests__/
│   ├── testSetup.js                   # MongoDB Memory Server helpers
│   ├── users.test.js                  # User endpoint integration tests
│   ├── transactions.test.js           # Transaction CRUD + summary integration tests
│   └── analytics.test.js              # Pure analytics & AI helper unit tests
├── .env                               # Your local environment variables (not committed)
├── .env.example                       # Template — copy to .env and fill in
├── package.json
└── README.md
```

---

## Prerequisites

| Tool | Version | How to check |
|---|---|---|
| **Node.js** | 18 or higher | `node -v` |
| **npm** | 8 or higher | `npm -v` |
| **MongoDB** | 6+ local **OR** MongoDB Atlas free cluster | See below |

---

## MongoDB Setup

### Option A — MongoDB Atlas (Recommended) ☁️

**Step 1 — Create a free Atlas account**
Go to [https://www.mongodb.com/cloud/atlas/register](https://www.mongodb.com/cloud/atlas/register) and sign up.

**Step 2 — Create a free cluster**
Click **"Build a Database"** → choose **Free (M0)** tier → pick any region → **"Create"**.

**Step 3 — Create a database user**
1. Sidebar → **"Database Access"** → **"Add New Database User"**
2. Choose **Password** auth, set a username + strong password — save these
3. Role: **"Read and write to any database"** → **"Add User"**

**Step 4 — Whitelist your IP**
Sidebar → **"Network Access"** → **"Add IP Address"** → **"Allow Access From Anywhere"** → **"Confirm"**

**Step 5 — Get the connection string**
1. Sidebar → **"Database"** → **"Connect"** → **"Connect your application"**
2. Driver: **Node.js** → copy the string, replace `<password>`, add `/finedge` before `?`:
```
mongodb+srv://finedge_user:YourPassword@cluster0.xxxxx.mongodb.net/finedge?retryWrites=true&w=majority
```

**Step 6 — Paste into `.env`**
```env
MONGO_URI=mongodb+srv://finedge_user:YourPassword@cluster0.xxxxx.mongodb.net/finedge?retryWrites=true&w=majority
```

---

### Option B — Local MongoDB 🖥️

**macOS:**
```bash
brew tap mongodb/brew && brew install mongodb-community@7.0
brew services start mongodb-community@7.0
```

**Ubuntu:**
```bash
sudo apt-get install -y mongodb-org
sudo systemctl start mongod
```

**Windows:** Download the `.msi` installer from [https://www.mongodb.com/try/download/community](https://www.mongodb.com/try/download/community), install with **"Install as a Service"** checked.

**Local `.env` value:**
```env
MONGO_URI=mongodb://localhost:27017/finedge
```

---

## Installation & Configuration

```bash
# 1. Clone / unzip the project
cd finedge

# 2. Install dependencies
npm install

# 3. Copy environment template
cp .env.example .env
```

Open `.env` and fill in:

```env
PORT=3000
MONGO_URI=<your MongoDB connection string>
JWT_SECRET=<a long random string — keep this private>
JWT_EXPIRES_IN=7d
NODE_ENV=development
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100
CACHE_TTL_MS=60000
```

---

## Running the Server

```bash
npm run dev    # development — auto-restarts on file changes
npm start      # production
```

**Expected output:**
```
[DB] MongoDB connected successfully
🚀 FinEdge API running on http://localhost:3000
   Environment : development
   Health check: http://localhost:3000/health
   Swagger UI  : http://localhost:3000/api-docs
```

---

## Swagger / API Docs

```
http://localhost:3000/api-docs
```

### How to use Swagger

**Step 1 — Register**
Expand `POST /users/register` → **"Try it out"** → fill in your details → **"Execute"** → copy the `token`.

**Step 2 — Authorize**
Click the 🔒 **"Authorize"** button (top right) → paste your token → **"Authorize"** → **"Close"**.

**Step 3 — Call endpoints**
All subsequent calls automatically include your JWT. Try `GET /users/me`, add transactions, check `/summary`, set a budget, etc.

> Raw OpenAPI spec: `http://localhost:3000/api-docs.json`

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Server port |
| `MONGO_URI` | `mongodb://localhost:27017/finedge` | MongoDB connection string |
| `JWT_SECRET` | — | **Required.** Signs JWT tokens — keep private |
| `JWT_EXPIRES_IN` | `7d` | JWT expiry duration |
| `NODE_ENV` | `development` | `development` / `production` / `test` |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate limit window in ms (15 min) |
| `RATE_LIMIT_MAX` | `100` | Max requests per window per IP |
| `CACHE_TTL_MS` | `60000` | Summary cache TTL in ms (60 s) |

---

## API Reference

### Base URL: `http://localhost:3000`

**Auth header (all protected routes):**
```
Authorization: Bearer <your_jwt_token>
```

---

### Health

| Method | Route | Auth | Description |
|---|---|---|---|
| GET | `/health` | — | Server health check |

---

### Users

| Method | Route | Auth | Description |
|---|---|---|---|
| POST | `/users/register` | — | Register a new user |
| POST | `/users/login` | — | Login and receive JWT |
| GET | `/users/me` | ✅ | Get own profile |
| PATCH | `/users/me` | ✅ | Update name / phone / gender |
| PATCH | `/users/me/preferences` | ✅ | Update currency / budget / savings target |
| GET | `/users` | ✅ Admin | List all users (paginated) |
| GET | `/users/:id` | ✅ Admin | Get one user by ID |

**Register body:**
```json
{
  "name": "Priya Sharma",
  "email": "priya@example.com",
  "password": "MyPass@123",
  "phone": "9876543210",
  "countryCode": "91"
}
```
> Password rules: min 8 chars, 1 uppercase, 1 lowercase, 1 digit, 1 special character.

---

### Transactions

| Method | Route | Auth | Description |
|---|---|---|---|
| POST | `/transactions` | ✅ | Add a credit or debit |
| GET | `/transactions` | ✅ | List transactions (filterable + running balance) |
| GET | `/transactions/categories` | ✅ | Get category list for a given type |
| GET | `/transactions/:id` | ✅ | Get one transaction |
| PATCH | `/transactions/:id` | ✅ | Update a transaction |
| DELETE | `/transactions/:id` | ✅ | Soft-delete a transaction |

**Add transaction body:**
```json
{
  "type": "debit",
  "category": "food",
  "amount": 450,
  "description": "Lunch at Zomato",
  "date": "2025-03-15T12:00:00.000Z"
}
```

**Transaction types:**

| Type | Meaning |
|---|---|
| `credit` | Money coming IN — adds to balance |
| `debit` | Money going OUT — subtracts from balance |

**Credit categories:** `salary`, `freelance`, `trading`, `investment`, `business`, `refund`, `gift`, `other_credit`

**Debit categories:** `food`, `transport`, `entertainment`, `utilities`, `health`, `education`, `shopping`, `rent`, `investment_out`, `other_debit`

> ⚠️ **Type↔category cross-validation:** Submitting `type: credit` with `category: food` returns a 400 error — `"Category 'food' is not valid for a credit transaction."`

**Auto-categorization:** If you omit `category` (or both `type` and `category`) but include a `description`, the API infers them from keywords:

| Description contains | Inferred type | Inferred category |
|---|---|---|
| "salary credited", "March salary" | credit | salary |
| "Zerodha intraday profit" | credit | trading |
| "Amazon refund" | credit | refund |
| "Netflix subscription" | debit | entertainment |
| "Swiggy food order", "Zomato" | debit | food |
| "Uber", "Ola" | debit | transport |

**GET /transactions query params:**

| Param | Example | Description |
|---|---|---|
| `type` | `debit` | Filter by type (`credit` or `debit`) |
| `category` | `food` | Filter by category |
| `month` | `2025-03` | Filter by month (YYYY-MM) |
| `startDate` | `2025-03-01` | Start of date range |
| `endDate` | `2025-03-31` | End of date range |
| `sortBy` | `amount` | One of: `date`, `amount`, `createdAt` |
| `order` | `desc` | `asc` or `desc` |

**GET /transactions/categories:**
```
GET /transactions/categories?type=credit
GET /transactions/categories?type=debit
```
Use this to dynamically populate category dropdowns on the front-end.

**Running balance** — every write (POST / PATCH / DELETE) and GET `/transactions` returns:
```json
"runningBalance": {
  "totalCredit": 80000,
  "totalDebit": 32500,
  "balance": 47500
}
```

---

### Summary

| Method | Route | Auth | Description |
|---|---|---|---|
| GET | `/summary` | ✅ | Financial summary with AI tips |
| GET | `/summary?month=2025-03` | ✅ | Summary filtered to one month |

**Response:**
```json
{
  "status": "success",
  "source": "computed",
  "data": {
    "period": "2025-03",
    "summary": {
      "totalCredit": 80000,
      "totalDebit": 32450,
      "balance": 47550,
      "transactionCount": 12
    },
    "monthlyTrends": [
      { "month": "2025-03", "credit": 80000, "debit": 32450, "balance": 47550 }
    ],
    "categoryBreakdown": [
      { "category": "food", "total": 8200, "count": 6 },
      { "category": "shopping", "total": 7500, "count": 2 }
    ],
    "savingTips": [
      "Your food spend is high. Try meal prepping or cooking at home more often.",
      "Great job! You are saving 59.4% of your income. Consider investing the surplus."
    ]
  }
}
```

> Second call within the TTL returns `"source": "cache"`. Cache is invalidated automatically after any transaction write.

---

### Budget

| Method | Route | Auth | Description |
|---|---|---|---|
| POST | `/budget` | ✅ | Set (create or overwrite) monthly budget |
| GET | `/budget` | ✅ | Get live budget status |
| GET | `/budget/all` | ✅ | List all budgets |
| DELETE | `/budget/:id` | ✅ | Soft-delete a budget |

**Set budget body:**
```json
{
  "month": "2025-03",
  "monthlyLimit": 50000,
  "savingsTarget": 10000,
  "categoryLimits": [
    { "category": "food", "limit": 8000 },
    { "category": "entertainment", "limit": 3000 }
  ]
}
```

**GET /budget response:**
```json
{
  "month": "2025-03",
  "monthlyLimit": 50000,
  "savingsTarget": 10000,
  "investmentReserve": 10000,
  "spendableLimit": 40000,
  "totalCredit": 80000,
  "totalDebit": 32500,
  "balance": 47500,
  "remainingSpendable": 7500,
  "savingsStatus": "on_track",
  "warningMessage": null,
  "categoryStatus": [
    { "category": "food", "spent": 6200, "limit": 8000, "remaining": 1800, "status": "ok" }
  ]
}
```

`savingsStatus` values: `on_track` | `at_risk` | `exceeded`

---

### Investment Guard (Budget Preflight)

When you `POST /transactions` with a **debit**, the API checks whether the expense would eat into your savings target.

If it would, instead of saving, you get:
```json
{
  "status": "warning",
  "requiresConfirmation": true,
  "message": "This transaction will use ₹1,000 of your ₹10,000 investment reserve. Are you sure you want to proceed?",
  "warning": {
    "code": "SAVINGS_AT_RISK",
    "spendableLimit": 40000,
    "projectedExpenses": 41000,
    "shortfall": 1000
  }
}
```

To confirm and save anyway, re-submit the same body with `"confirmed": true`:
```json
{
  "type": "debit",
  "category": "shopping",
  "amount": 3000,
  "confirmed": true
}
```

Credit transactions skip the check entirely.

---

## Running Tests

Tests use **MongoDB Memory Server** — no real database or running server required.

```bash
npm test               # run all tests
npm run test:coverage  # with coverage report
```

**Expected output:**
```
PASS __tests__/analytics.test.js
PASS __tests__/users.test.js
PASS __tests__/transactions.test.js

Test Suites: 3 passed, 3 total
Tests:       70 passed, 70 total
```

Test suites cover:
- **analytics.test.js** — unit tests for all analytics & AI helper functions
- **users.test.js** — integration tests for register, login, profile, update
- **transactions.test.js** — integration tests for CRUD, filters, summary, budget preflight

---

## Bonus Features Implemented

| Bonus | What was built |
|---|---|
| **A. Analytics & Reporting** | `/summary` returns totalCredit/totalDebit/balance, monthly trends, and category breakdown. GET `/transactions` supports filtering by type, category, date range, and month. |
| **B. AI / Automation** | `autoCategorize()` infers both type and category from description keywords. `generateSavingTips()` produces personalised advice based on spending patterns and user preferences. |
| **C. Data Persistence** | MongoDB via Mongoose (primary). `fileStore.js` provides `readData`/`writeData` using `fs/promises` for JSON file persistence. |
| **D. Advanced Middleware** | Rate limiter, CORS, request logger, in-memory TTL cache on `/summary` with prefix invalidation on every transaction write. |

---

## Requirements Coverage

| Requirement | Status | Where |
|---|---|---|
| npm init / package.json | ✅ | `package.json` |
| MVC folder structure | ✅ | `controllers/`, `services/`, `models/`, `routes/` |
| `/health` route | ✅ | `app.js` |
| POST `/users` (register) | ✅ | `routes/userRoutes.js` |
| POST `/transactions` | ✅ | `routes/transactionRoutes.js` |
| GET `/transactions` | ✅ | `routes/transactionRoutes.js` |
| GET `/transactions/:id` | ✅ | `routes/transactionRoutes.js` |
| PATCH `/transactions/:id` | ✅ | `routes/transactionRoutes.js` |
| DELETE `/transactions/:id` | ✅ | `routes/transactionRoutes.js` |
| GET `/summary` | ✅ | `app.js` |
| async/await throughout | ✅ | All controllers and services |
| Global error handler | ✅ | `middleware/errorHandler.js` |
| Request logging | ✅ | `middleware/logger.js` |
| Transaction validation | ✅ | `middleware/validator.js` |
| Modular routes & controllers | ✅ | `routes/`, `controllers/` |
| Reusable services | ✅ | `services/` |
| Environment variables | ✅ | `.env`, `config/config.js` |
| Custom error classes | ✅ | `utils/errors.js`, `config/errorCodes.js` |
| `fs/promises` file persistence | ✅ | `utils/fileStore.js` |
| Test cases | ✅ | `__tests__/` — 70 tests |
| JWT-based auth | ✅ | `middleware/authenticate.js` |

---

## Design Decisions

### Credit / Debit over Income / Expense
`credit` and `debit` are the standard accounting terms. A salary, a trading profit, and a refund are all credits. A grocery bill, rent, and an SIP contribution are all debits. This mirrors how banks present data and removes ambiguity.

### Category split by type
Credit and debit categories are separate enum lists with cross-validation — you cannot submit `type: credit` with `category: food`. This prevents data entry mistakes and makes analytics more meaningful.

### Budget with investment guard
`spendableLimit = monthlyLimit − savingsTarget`. Before saving any debit, the API computes whether `currentExpenses + newAmount > spendableLimit`. If so, it returns a warning instead of saving — the user must explicitly confirm. This makes the savings target a soft guardrail, not just a display number.

### Dynamic model registry
All controllers access MongoDB through `Dynamic.*` (findAwait, add, updateOne, aggregateGeneral) rather than importing Mongoose models directly. Models self-register in `config.DYNAMIC_MODELS` on first `require()`. This decouples the HTTP layer from the data layer.

### Soft-delete
Deleting transactions permanently would corrupt historical analytics and budget calculations. Soft-delete (`isDeleted: true`) hides records from all user-facing queries while keeping the data for auditing.

### In-memory cache with TTL
`/summary` aggregates all transactions on every call. With a 60-second TTL cache, repeated dashboard refreshes hit memory instead of MongoDB. The cache is invalidated by prefix after every transaction write so data is never stale after a mutation.

### entryPoint / exitPoint middleware
Every request gets a unique `txId` (UUID) attached at `entryPoint` for log tracing. Controllers set `req.apiStatus` (never call `res.json` directly). `exitPoint` reads `req.apiStatus` and sends the final consistent response — keeps controllers clean and response shape uniform across all endpoints.
