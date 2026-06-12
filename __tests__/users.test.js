/**
 * Integration tests for User endpoints.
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

// ─── Helper ───────────────────────────────────────────────────────────────────

const validUser = {
  name: 'Test User',
  email: 'test@example.com',
  password: 'Test@1234',
  phone: '9876543210',
  countryCode: '91',
};

async function registerAndLogin(overrides = {}) {
  const payload = { ...validUser, ...overrides };
  const reg = await request(app).post('/users/register').send(payload);
  return { token: reg.body.data?.token, user: reg.body.data?.user, res: reg };
}

// ─── Health ───────────────────────────────────────────────────────────────────

describe('GET /health', () => {
  it('returns 200 with correct shape', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.message).toBe('FinEdge API is running');
    expect(res.body).toHaveProperty('timestamp');
  });
});

// ─── 404 ──────────────────────────────────────────────────────────────────────

describe('Unknown routes', () => {
  it('returns 404 for unknown route', async () => {
    const res = await request(app).get('/nonexistent');
    expect(res.statusCode).toBe(404);
    expect(res.body.status).toBe('error');
  });
});

// ─── Registration ─────────────────────────────────────────────────────────────

describe('POST /users/register', () => {
  it('registers a new user and returns token + public profile', async () => {
    const { res } = await registerAndLogin();
    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe('success');
    expect(res.body.data).toHaveProperty('token');
    expect(res.body.data.user).toHaveProperty('_id');
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(res.body.data.user).not.toHaveProperty('isDeleted');
  });

  it('rejects duplicate email with 409', async () => {
    await registerAndLogin();
    const { res } = await registerAndLogin();
    expect(res.statusCode).toBe(409);
  });

  it('rejects weak password with 400', async () => {
    const res = await request(app)
      .post('/users/register')
      .send({ ...validUser, password: 'weak' });
    expect(res.statusCode).toBe(400);
  });

  it('rejects missing name with 400', async () => {
    const { name: _n, ...rest } = validUser;
    const res = await request(app).post('/users/register').send(rest);
    expect(res.statusCode).toBe(400);
  });

  it('rejects invalid email with 400', async () => {
    const res = await request(app)
      .post('/users/register')
      .send({ ...validUser, email: 'not-an-email' });
    expect(res.statusCode).toBe(400);
  });

  it('accepts optional gender field', async () => {
    const res = await request(app)
      .post('/users/register')
      .send({ ...validUser, email: 'g@test.com', gender: 'FEMALE' });
    expect(res.statusCode).toBe(201);
    expect(res.body.data.user.gender).toBe('FEMALE');
  });

  it('rejects invalid gender with 400', async () => {
    const res = await request(app)
      .post('/users/register')
      .send({ ...validUser, email: 'g2@test.com', gender: 'OTHER' });
    expect(res.statusCode).toBe(400);
  });
});

// ─── Login ────────────────────────────────────────────────────────────────────

describe('POST /users/login', () => {
  it('logs in a registered user and returns token', async () => {
    await registerAndLogin();
    const res = await request(app)
      .post('/users/login')
      .send({ email: validUser.email, password: validUser.password });
    expect(res.statusCode).toBe(200);
    expect(res.body.data).toHaveProperty('token');
  });

  it('rejects wrong password with 401', async () => {
    await registerAndLogin();
    const res = await request(app)
      .post('/users/login')
      .send({ email: validUser.email, password: 'WrongPass@9' });
    expect(res.statusCode).toBe(401);
  });

  it('rejects non-existent email with 401', async () => {
    const res = await request(app)
      .post('/users/login')
      .send({ email: 'nobody@example.com', password: 'Any@1234' });
    expect(res.statusCode).toBe(401);
  });
});

// ─── Profile ──────────────────────────────────────────────────────────────────

describe('GET /users/me', () => {
  it('returns the authenticated user profile', async () => {
    const { token } = await registerAndLogin();
    const res = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.data.user.email).toBe(validUser.email);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/users/me');
    expect(res.statusCode).toBe(401);
  });

  it('returns 401 with a malformed token', async () => {
    const res = await request(app)
      .get('/users/me')
      .set('Authorization', 'Bearer bad.token.here');
    expect(res.statusCode).toBe(401);
  });
});

// ─── Update Profile ───────────────────────────────────────────────────────────

describe('PATCH /users/me', () => {
  it('updates name successfully', async () => {
    const { token } = await registerAndLogin();
    const res = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Updated Name' });
    expect(res.statusCode).toBe(200);
    expect(res.body.data.user.name).toBe('Updated Name');
  });

  it('rejects empty body with 400', async () => {
    const { token } = await registerAndLogin();
    const res = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(res.statusCode).toBe(400);
  });

  it('rejects invalid phone with 400', async () => {
    const { token } = await registerAndLogin();
    const res = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: 'abc' });
    expect(res.statusCode).toBe(400);
  });
});

// ─── Preferences ──────────────────────────────────────────────────────────────

describe('PATCH /users/me/preferences', () => {
  it('updates currency and budget', async () => {
    const { token } = await registerAndLogin();
    const res = await request(app)
      .patch('/users/me/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'USD', monthlyBudget: 2000, savingsTarget: 500 });
    expect(res.statusCode).toBe(200);
    expect(res.body.data.user.preferences.currency).toBe('USD');
    expect(res.body.data.user.preferences.monthlyBudget).toBe(2000);
  });

  it('rejects invalid currency with 400', async () => {
    const { token } = await registerAndLogin();
    const res = await request(app)
      .patch('/users/me/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'DOGECOIN' });
    expect(res.statusCode).toBe(400);
  });
});
