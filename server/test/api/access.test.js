const { test } = require('node:test');
const assert = require('node:assert/strict');
const { useApi, call, newUser } = require('./helpers');
const app = require('../../app');

useApi();

//everything else needs a sign-in or the job secret. Add an endpoint here only if anyone may use it
const PUBLIC = [
  'POST /auth/register',
  'POST /auth/login',
  'POST /auth/verify-email',
  'POST /auth/forgot-password',
  'POST /auth/reset-password',
  'GET /promo/go/:kind/:id',
];

const endpoints = Object.entries(app.routers).flatMap(([base, router]) =>
  router.stack
    .filter((layer) => layer.route)
    .flatMap(({ route }) =>
      Object.keys(route.methods).map((method) => ({
        method: method.toUpperCase(),
        path: `${base.replace('/api', '')}${route.path}`.replace(/\/$/, ''),
      })),
    ),
);

const nameOf = ({ method, path }) => `${method} ${path}`;
const urlOf = ({ path }) => path.replace(/:\w+/g, '1');

test('finds the endpoints', () => {
  assert.ok(endpoints.length > 40);
  assert.deepEqual(
    PUBLIC.filter((name) => !endpoints.some((e) => nameOf(e) === name)),
    [],
  );
});

test('only the public endpoints work without signing in', async () => {
  const open = [];
  for (const endpoint of endpoints) {
    const { status } = await call(endpoint.method, urlOf(endpoint));
    if (status !== 401) open.push(nameOf(endpoint));
  }
  assert.deepEqual(open.sort(), [...PUBLIC].sort());
});

test('the whole planner and shopping list are only for Premium', async () => {
  const free = await newUser();
  const premium = endpoints.filter((e) => /^\/(planner|shopping)/.test(e.path));
  assert.ok(premium.length > 0);
  for (const endpoint of premium) {
    const { status, body } = await call(endpoint.method, urlOf(endpoint), { token: free.token });
    assert.deepEqual([status, body.code], [403, 'PREMIUM_REQUIRED'], nameOf(endpoint));
  }
});

test('one user can send 300 requests a minute, others are not affected', async () => {
  const [user, other] = [await newUser(), await newUser()];
  const statuses = [];
  for (let i = 0; i < 10; i++)
    statuses.push(...(await Promise.all(Array.from({ length: 30 }, () => user.get('/auth/me').then((r) => r.status)))));
  assert.ok(statuses.every((status) => status === 200));
  assert.equal((await user.get('/pantry')).status, 429);
  assert.equal((await other.get('/pantry')).status, 200);
});
