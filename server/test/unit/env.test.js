const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkEnv } = require('../../config/env');

const enough = { MONGO_URI: 'mongodb://x', JWT_SECRET: 'x'.repeat(32) };

test('names the settings the server can not start without', () => {
  assert.deepEqual(checkEnv({}).missing, ['MONGO_URI', 'JWT_SECRET']);
  assert.deepEqual(checkEnv(enough).missing, []);
  assert.deepEqual(checkEnv({ ...enough, NODE_ENV: 'production' }).missing, ['CLIENT_URL']);
});

test('warns about switched off features and a short secret, never prints values', () => {
  const { warnings } = checkEnv({ ...enough, JWT_SECRET: 'short-one', GEMINI_API_KEY: 'x' });
  assert.ok(warnings.some((w) => w.includes('RESEND_API_KEY')));
  assert.ok(warnings.some((w) => w.includes('JWT_SECRET is short')));
  assert.equal(
    warnings.some((w) => w.includes('GEMINI') || w.includes('short-one')),
    false,
  );
});
