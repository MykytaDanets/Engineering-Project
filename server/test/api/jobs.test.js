const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { useApi, call, newUser, mails, resend, spoonacular, rawRecipe, food, inDays } = require('./helpers');

useApi();

const run = (secret = 'job-secret') => call('POST', '/jobs/expiry-reminders', { headers: { Authorization: `Bearer ${secret}` } });

async function userWithMilk(options) {
  const user = await newUser({ premium: true, ...options });
  mails.length = 0;
  await user.post('/pantry/items', food('milk', { unit: 'L', expiryDate: inDays(1) }));
  return user;
}

describe('expiry reminders', () => {
  test('need the secret', async () => {
    assert.equal((await run('wrong')).status, 401);
  });

  test('one email per item, with a recipe', async () => {
    spoonacular.recipes = [rawRecipe(201, [['milk', 100, 'ml']])];
    const user = await userWithMilk();
    assert.deepEqual((await run()).body, { pantries: 1, emails: 1, failed: 0, items: 1, dryRun: false });
    assert.equal(mails[0].to[0], user.email);
    assert.match(mails[0].text, /Milk – tomorrow/);
    assert.match(mails[0].text, /recipes\?open=201/);
    assert.equal((await run()).body.emails, 0);
  });

  test('try again later when the email fails', async () => {
    await userWithMilk();
    resend.fail = true;
    assert.equal((await run()).body.failed, 1);
    resend.fail = false;
    assert.equal((await run()).body.emails, 1);
  });

  test('skip Free, unconfirmed and switched off users', async () => {
    await userWithMilk({ premium: false });
    await userWithMilk({ verified: false });
    await userWithMilk({ emailReminders: false });
    assert.equal((await run()).body.emails, 0);
  });

  test('skip food that is already expired or keeps longer', async () => {
    const user = await newUser({ premium: true });
    for (const days of [-1, 5]) await user.post('/pantry/items', food('rice', { expiryDate: inDays(days) }));
    assert.equal((await run()).body.pantries, 0);
  });
});

describe('partner links', () => {
  test('count the click and only go to known addresses', async () => {
    const res = await call('GET', '/promo/go/partner/amazon?q=olive%20oil');
    assert.equal(res.status, 302);
    assert.match(res.headers.get('location'), /^https:\/\/www\.amazon\.pl\/s\?k=olive\+oil/);
    assert.equal((await call('GET', '/promo/go/partner/evil?q=x')).status, 404);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const stats = await call('GET', '/jobs/promo-stats', { headers: { Authorization: 'Bearer job-secret' } });
    assert.deepEqual(stats.body.stats, [{ views: 0, clicks: 1, kind: 'partner', id: 'amazon' }]);
  });
});
