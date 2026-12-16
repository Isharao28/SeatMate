const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'seatmate_unit_test_secret_32_characters_min';
process.env.JWT_EXPIRES_IN = '1h';

const { createApp } = require('../app');
const { User } = require('../models/User');
const { signToken } = require('../utils/jwt');

const startTestServer = async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};

test('Milestone 3 Auth Unit & Route Tests (mocked User model persistence)', async (t) => {
  const users = [];
  const origFindOne = User.findOne;
  const origCreate = User.create;
  const origFindById = User.findById;

  User.findOne = (query) => {
    const match = users.find((u) => u.email === query.email) || null;
    const makeDoc = (u) => {
      if (!u) return null;
      return {
        ...u,
        comparePassword: (candidate) => bcrypt.compare(candidate, u.passwordHash),
        toJSON: () => {
          const copy = { ...u };
          delete copy.passwordHash;
          return copy;
        },
      };
    };
    const result = makeDoc(match);
    return {
      select: async () => result,
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    };
  };

  User.create = async ({ name, email, password, role }) => {
    const passwordHash = await bcrypt.hash(password, 10);
    const created = {
      _id: new mongoose.Types.ObjectId(),
      name,
      email,
      passwordHash,
      role,
      createdAt: new Date().toISOString(),
    };
    users.push(created);
    return {
      ...created,
      toJSON: () => {
        const copy = { ...created };
        delete copy.passwordHash;
        return copy;
      },
    };
  };

  User.findById = async (id) => {
    const found = users.find((u) => u._id.toString() === String(id)) || null;
    if (!found) return null;
    return {
      ...found,
      toJSON: () => {
        const copy = { ...found };
        delete copy.passwordHash;
        return copy;
      },
    };
  };

  t.after(() => {
    User.findOne = origFindOne;
    User.create = origCreate;
    User.findById = origFindById;
  });

  const srv = await startTestServer();
  t.after(async () => srv.close());

  await t.test('POST /api/auth/register rejects invalid inputs with 400', async () => {
    const res = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'bad-email', password: '123' }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
  });

  await t.test('POST /api/auth/register ignores role escalation and hides password', async () => {
    const res = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Jane Doe',
        email: 'Jane@Example.com',
        password: 'Password123!',
        role: 'admin',
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.token);
    assert.equal(body.user.email, 'jane@example.com');
    assert.equal(body.user.role, 'customer');
    assert.equal(body.user.password, undefined);
    assert.equal(body.user.passwordHash, undefined);
  });

  await t.test('POST /api/auth/register prevents duplicate email with 409', async () => {
    const res = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Jane Two',
        email: 'jane@example.com',
        password: 'Password123!',
      }),
    });
    assert.equal(res.status, 409);
    const body = await res.json();
    assert.equal(body.success, false);
  });

  let customerToken;
  await t.test('POST /api/auth/login verifies bcrypt password and returns JWT', async () => {
    const badRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'jane@example.com', password: 'WrongPassword' }),
    });
    assert.equal(badRes.status, 401);

    const okRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'jane@example.com', password: 'Password123!' }),
    });
    assert.equal(okRes.status, 200);
    const body = await okRes.json();
    assert.equal(body.success, true);
    assert.ok(body.token);
    assert.equal(body.user.password, undefined);
    assert.equal(body.user.passwordHash, undefined);
    customerToken = body.token;
  });

  await t.test('GET /api/auth/me requires valid JWT and returns user without password', async () => {
    const noAuth = await fetch(`${srv.baseUrl}/api/auth/me`);
    assert.equal(noAuth.status, 401);

    const badAuth = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    assert.equal(badAuth.status, 401);

    const okAuth = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(okAuth.status, 200);
    const body = await okAuth.json();
    assert.equal(body.user.email, 'jane@example.com');
    assert.equal(body.user.role, 'customer');
    assert.equal(body.user.passwordHash, undefined);
  });

  await t.test('requireAdmin middleware rejects customer (403) and allows admin', async () => {
    const { requireAdmin } = require('../middleware/authMiddleware');
    const adminUser = await User.create({
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'AdminPassword123!',
      role: 'admin',
    });
    const adminToken = signToken(adminUser);
    assert.ok(adminToken);

    let customerErr = null;
    requireAdmin({ user: { role: 'customer' } }, {}, (err) => {
      customerErr = err;
    });
    assert.equal(customerErr.statusCode, 403);

    let adminErr = 'unset';
    requireAdmin({ user: { role: 'admin' } }, {}, (err) => {
      adminErr = err;
    });
    assert.equal(adminErr, undefined);
  });
});

