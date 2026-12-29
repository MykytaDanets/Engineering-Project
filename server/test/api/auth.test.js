const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { useApi, call, newUser, mails, mailTo, tokenIn, PASSWORD } = require('./helpers');

useApi();

const login = (email, password = PASSWORD, from) => call('POST', '/auth/login', { body: { email, password }, from });

describe('register and login', () => {
  test('a new user can register and log in', async () => {
    const user = await newUser();
    const res = await login(user.email.toUpperCase());
    assert.equal(res.status, 200);
    assert.equal(res.body.user.password, undefined);
    assert.equal((await call('GET', '/pantry', { token: res.body.token })).status, 200);
  });

  test('refuses a used email, a short password and database operators', async () => {
    const user = await newUser();
    const register = (change) =>
      call('POST', '/auth/register', { body: { name: 'A', email: 'new@example.com', password: PASSWORD, ...change } });
    assert.equal((await register({ email: user.email })).status, 409);
    assert.equal((await register({ password: '123' })).status, 400);
    assert.equal((await register({ email: { $gt: '' } })).status, 400);
    assert.equal((await call('POST', '/auth/login', { body: { email: { $in: [user.email] }, password: PASSWORD } })).status, 400);
  });

  test('needs a valid token', async () => {
    assert.equal((await call('GET', '/pantry')).status, 401);
    assert.equal((await call('GET', '/pantry', { token: 'wrong' })).status, 401);
  });

  test('blocks an account after 10 wrong passwords from any address', async () => {
    const user = await newUser();
    for (let i = 0; i < 10; i++) assert.equal((await login(user.email, 'wrong')).status, 401);
    assert.equal((await login(user.email)).status, 429);
    assert.equal((await login((await newUser()).email)).status, 200);
  });
});

describe('email confirmation', () => {
  test('the link confirms the email, a wrong one does not', async () => {
    const user = await newUser({ verified: false });
    const token = tokenIn(await mailTo(user.email, 'Confirm'));
    assert.equal((await call('POST', '/auth/verify-email', { body: { token: 'wrong' } })).status, 400);
    assert.equal((await user.get('/billing/status')).body.emailVerified, false);
    assert.equal((await call('POST', '/auth/verify-email', { body: { token } })).status, 200);
    assert.equal((await user.get('/billing/status')).body.emailVerified, true);
  });
});

describe('sending the confirmation again', () => {
  test('at most once a minute, and only while it is needed', async () => {
    const user = await newUser({ verified: false });
    await mailTo(user.email, 'Confirm');
    assert.equal((await user.post('/auth/resend-verification')).status, 429);
    await user.setTokenAge('verifyToken', 61);
    mails.length = 0;
    assert.equal((await user.post('/auth/resend-verification')).body.sent, true);
    await mailTo(user.email, 'Confirm');
    assert.equal((await (await newUser()).post('/auth/resend-verification')).body.verified, true);
  });
});

describe('own account', () => {
  test('reading it never returns the password or link tokens', async () => {
    const user = await newUser();
    const { body } = await user.get('/auth/me');
    assert.equal(body.user.email, user.email);
    assert.deepEqual(
      ['password', 'verifyToken', 'resetToken'].filter((key) => key in body.user),
      [],
    );
  });

  test('only the reminder setting can be changed', async () => {
    const user = await newUser();
    assert.equal(
      (await user.patch('/auth/me', { emailReminders: false, subscriptionStatus: 'active' })).body.user.emailReminders,
      false,
    );
    assert.equal((await user.load()).subscriptionStatus, 'none');
    assert.equal((await user.patch('/auth/me', { subscriptionStatus: 'active' })).status, 400);
  });
});

describe('passwords', () => {
  const forgot = (email) => call('POST', '/auth/forgot-password', { body: { email } });
  const reset = (token, password) => call('POST', '/auth/reset-password', { body: { token, password } });

  test('a reset link works once and signs out every device', async () => {
    const user = await newUser();
    await forgot(user.email);
    const token = tokenIn(await mailTo(user.email, 'Reset'));
    assert.equal((await reset(token, 'new-password')).status, 200);
    assert.equal((await reset(token, 'other-password')).status, 400);
    assert.equal((await user.get('/pantry')).status, 401);
    assert.equal((await login(user.email)).status, 401);
    assert.equal((await login(user.email, 'new-password')).status, 200);
  });

  test('an expired link does not work', async () => {
    const user = await newUser();
    await forgot(user.email);
    const token = tokenIn(await mailTo(user.email, 'Reset'));
    const saved = await user.load();
    saved.resetToken.expires = new Date(0);
    await saved.save();
    assert.equal((await reset(token, 'new-password')).status, 400);
  });

  test('does not tell whether an account exists', async () => {
    const user = await newUser();
    const [known, unknown] = [await forgot(user.email), await forgot('nobody@example.com')];
    assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]);
    assert.equal(
      mails.some((m) => m.to[0] === 'nobody@example.com'),
      false,
    );
  });

  test('changing it keeps this device and signs out the others', async () => {
    const user = await newUser();
    assert.equal(
      (await user.post('/auth/change-password', { currentPassword: 'wrong', newPassword: 'new-password' })).status,
      403,
    );
    const res = await user.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'new-password' });
    assert.equal((await call('GET', '/pantry', { token: res.body.token })).status, 200);
    assert.equal((await user.get('/pantry')).status, 401);
  });
});

describe('answers', () => {
  test('errors are always JSON', async () => {
    assert.deepEqual((await call('POST', '/auth/login', { body: '{broken' })).body, { message: 'Invalid JSON' });
    assert.equal((await call('GET', '/nothing')).body.message, 'Not found');
    assert.equal((await call('POST', '/auth/login')).status, 400);
  });

  test('security headers are set', async () => {
    const { headers } = await call('GET', '/health');
    assert.equal(headers.get('x-content-type-options'), 'nosniff');
    assert.equal(headers.get('x-powered-by'), null);
  });
});
