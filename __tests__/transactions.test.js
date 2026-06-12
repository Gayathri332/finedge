/**
 * Integration tests for Transaction endpoints and /summary.
 * Uses mongodb-memory-server — no real DB or files needed.
 */

process.env.JWT_SECRET = 'test_secret_finedge';
process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../src/app');
const cache = require('../src/utils/cache');
const { connectDB, clearDB, disconnectDB } = require('./testSetup');

beforeAll(async () => {
  await connectDB();
});

afterAll(async () => {
  await disconnectDB();
});

beforeEach(async () => {
  await clearDB();
  cache.clear();
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

const user1 = {
  name: 'Alice Finance',
  email: 'alice@example.com',
  password: 'Alice@1234',
  phone: '9000000001',
  countryCode: '91',
};

const user2 = {
  name: 'Bob Spender',
  email: 'bob@example.com',
  password: 'Bob@12345',
  phone: '9000000002',
  countryCode: '91',
};

async function register(userData) {
  const res = await request(app).post('/users/register').send(userData);
  return { token: res.body.data?.token, userId: res.body.data?.user?._id };
}

async function addTxn(token, body) {
  return request(app)
    .post('/transactions')
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

const salaryTxn = {
  type: 'income',
  category: 'salary',
  amount: 75000,
  description: 'March salary',
  date: '2025-03-01T00:00:00.000Z',
};

const foodTxn = {
  type: 'expense',
  category: 'food',
  amount: 1200,
  description: 'Lunch',
  date: '2025-03-10T00:00:00.000Z',
};

const rentTxn = {
  type: 'expense',
  category: 'rent',
  amount: 15000,
  description: 'March rent',
  date: '2025-03-02T00:00:00.000Z',
};

// ─── POST /transactions ───────────────────────────────────────────────────────

describe('POST /transactions', () => {
  it('creates an income transaction', async () => {
    const { token } = await register(user1);
    const res = await addTxn(token, salaryTxn);
    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe('success');
    expect(res.body.data.transaction.amount).toBe(75000);
    expect(res.body.data.transaction.type).toBe('income');
  });

  it('creates an expense transaction', async () => {
    const { token } = await register(user1);
    const res = await addTxn(token, foodTxn);
    expect(res.statusCode).toBe(201);
    expect(res.body.data.transaction.category).toBe('food');
  });

  it('auto-categorizes when category omitted but description given', async () => {
    const { token } = await register(user1);
    const res = await addTxn(token, {
      type: 'expense',
      amount: 300,
      description: 'Netflix subscription',
      // no category — should be auto-set to "entertainment"
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.data.transaction.category).toBe('entertainment');
  });

  it('rejects missing type with 400', async () => {
    const { token } = await register(user1);
    const res = await addTxn(token, { category: 'food', amount: 100 });
    expect(res.statusCode).toBe(400);
  });

  it('rejects invalid category with 400', async () => {
    const { token } = await register(user1);
    const res = await addTxn(token, { type: 'expense', category: 'junk', amount: 100 });
    expect(res.statusCode).toBe(400);
  });

  it('rejects zero or negative amount with 400', async () => {
    const { token } = await register(user1);
    const res = await addTxn(token, { type: 'expense', category: 'food', amount: -50 });
    expect(res.statusCode).toBe(400);
  });

  it('rejects unauthenticated request with 401', async () => {
    const res = await request(app).post('/transactions').send(salaryTxn);
    expect(res.statusCode).toBe(401);
  });
});

// ─── GET /transactions ────────────────────────────────────────────────────────

describe('GET /transactions', () => {
  it('returns all transactions for the user', async () => {
    const { token } = await register(user1);
    await addTxn(token, salaryTxn);
    await addTxn(token, foodTxn);

    const res = await request(app)
      .get('/transactions')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.count).toBe(2);
    expect(res.body.data.transactions).toHaveLength(2);
  });

  it('does not return another user\'s transactions', async () => {
    const a = await register(user1);
    const b = await register(user2);
    await addTxn(a.token, salaryTxn);

    const res = await request(app)
      .get('/transactions')
      .set('Authorization', `Bearer ${b.token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.count).toBe(0);
  });

  it('filters by type=income', async () => {
    const { token } = await register(user1);
    await addTxn(token, salaryTxn);
    await addTxn(token, foodTxn);

    const res = await request(app)
      .get('/transactions?type=income')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.count).toBe(1);
    expect(res.body.data.transactions[0].type).toBe('income');
  });

  it('filters by category', async () => {
    const { token } = await register(user1);
    await addTxn(token, salaryTxn);
    await addTxn(token, foodTxn);
    await addTxn(token, rentTxn);

    const res = await request(app)
      .get('/transactions?category=rent')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.count).toBe(1);
    expect(res.body.data.transactions[0].category).toBe('rent');
  });

  it('filters by month', async () => {
    const { token } = await register(user1);
    await addTxn(token, { ...salaryTxn, date: '2025-02-01T00:00:00.000Z' });
    await addTxn(token, { ...foodTxn,   date: '2025-03-10T00:00:00.000Z' });

    const res = await request(app)
      .get('/transactions?month=2025-03')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.count).toBe(1);
    expect(res.body.data.transactions[0].category).toBe('food');
  });

  it('rejects invalid type with 400', async () => {
    const { token } = await register(user1);
    const res = await request(app)
      .get('/transactions?type=garbage')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(400);
  });
});

// ─── GET /transactions/:id ────────────────────────────────────────────────────

describe('GET /transactions/:id', () => {
  it('returns a single transaction', async () => {
    const { token } = await register(user1);
    const add = await addTxn(token, salaryTxn);
    const id = add.body.data.transaction._id;

    const res = await request(app)
      .get(`/transactions/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.transaction._id).toBe(id);
  });

  it('returns 404 for non-existent id', async () => {
    const { token } = await register(user1);
    const res = await request(app)
      .get('/transactions/000000000000000000000001')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(404);
  });

  it('returns 403 when accessing another user\'s transaction', async () => {
    const a = await register(user1);
    const b = await register(user2);
    const add = await addTxn(a.token, salaryTxn);
    const id = add.body.data.transaction._id;

    const res = await request(app)
      .get(`/transactions/${id}`)
      .set('Authorization', `Bearer ${b.token}`);
    expect(res.statusCode).toBe(403);
  });
});

// ─── PATCH /transactions/:id ──────────────────────────────────────────────────

describe('PATCH /transactions/:id', () => {
  it('updates amount and description', async () => {
    const { token } = await register(user1);
    const add = await addTxn(token, foodTxn);
    const id = add.body.data.transaction._id;

    const res = await request(app)
      .patch(`/transactions/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 2500, description: 'Dinner' });
    expect(res.statusCode).toBe(200);
    expect(res.body.data.transaction.amount).toBe(2500);
    expect(res.body.data.transaction.description).toBe('Dinner');
  });

  it('rejects empty body with 400', async () => {
    const { token } = await register(user1);
    const add = await addTxn(token, foodTxn);
    const id = add.body.data.transaction._id;

    const res = await request(app)
      .patch(`/transactions/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(res.statusCode).toBe(400);
  });

  it('returns 403 when updating another user\'s transaction', async () => {
    const a = await register(user1);
    const b = await register(user2);
    const add = await addTxn(a.token, foodTxn);
    const id = add.body.data.transaction._id;

    const res = await request(app)
      .patch(`/transactions/${id}`)
      .set('Authorization', `Bearer ${b.token}`)
      .send({ amount: 1 });
    expect(res.statusCode).toBe(403);
  });
});

// ─── DELETE /transactions/:id ─────────────────────────────────────────────────

describe('DELETE /transactions/:id', () => {
  it('soft-deletes a transaction and removes it from list', async () => {
    const { token } = await register(user1);
    const add = await addTxn(token, foodTxn);
    const id = add.body.data.transaction._id;

    const del = await request(app)
      .delete(`/transactions/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.statusCode).toBe(200);

    // Should not appear in list anymore
    const list = await request(app)
      .get('/transactions')
      .set('Authorization', `Bearer ${token}`);
    expect(list.body.data.count).toBe(0);
  });

  it('returns 404 after deleting the same transaction twice', async () => {
    const { token } = await register(user1);
    const add = await addTxn(token, foodTxn);
    const id = add.body.data.transaction._id;

    await request(app)
      .delete(`/transactions/${id}`)
      .set('Authorization', `Bearer ${token}`);

    const res = await request(app)
      .delete(`/transactions/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(404);
  });
});

// ─── GET /summary ─────────────────────────────────────────────────────────────

describe('GET /summary', () => {
  it('returns correct income, expense, and balance totals', async () => {
    const { token } = await register(user1);
    await addTxn(token, salaryTxn);   // 75000 income
    await addTxn(token, foodTxn);     // 1200  expense
    await addTxn(token, rentTxn);     // 15000 expense

    const res = await request(app)
      .get('/summary')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.summary.totalIncome).toBe(75000);
    expect(res.body.data.summary.totalExpenses).toBe(16200);
    expect(res.body.data.summary.balance).toBe(58800);
    expect(res.body.data.summary.transactionCount).toBe(3);
  });

  it('returns summary filtered by month', async () => {
    const { token } = await register(user1);
    await addTxn(token, { ...salaryTxn, date: '2025-02-01T00:00:00.000Z', amount: 60000 });
    await addTxn(token, { ...salaryTxn, date: '2025-03-01T00:00:00.000Z', amount: 75000 });
    await addTxn(token, { ...foodTxn,   date: '2025-03-10T00:00:00.000Z', amount: 1500 });

    const res = await request(app)
      .get('/summary?month=2025-03')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.summary.totalIncome).toBe(75000);
    expect(res.body.data.summary.totalExpenses).toBe(1500);
  });

  it('uses cache on second request (source=cache)', async () => {
    const { token } = await register(user1);
    await addTxn(token, salaryTxn);

    await request(app).get('/summary').set('Authorization', `Bearer ${token}`);
    const res = await request(app).get('/summary').set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.source).toBe('cache');
  });

  it('includes monthlyTrends and categoryBreakdown', async () => {
    const { token } = await register(user1);
    await addTxn(token, salaryTxn);
    await addTxn(token, foodTxn);

    const res = await request(app)
      .get('/summary')
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.data).toHaveProperty('monthlyTrends');
    expect(res.body.data).toHaveProperty('categoryBreakdown');
    expect(res.body.data).toHaveProperty('savingTips');
    expect(Array.isArray(res.body.data.savingTips)).toBe(true);
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get('/summary');
    expect(res.statusCode).toBe(401);
  });

  it('rejects invalid month format with 400', async () => {
    const { token } = await register(user1);
    const res = await request(app)
      .get('/summary?month=march-2025')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(400);
  });
});
