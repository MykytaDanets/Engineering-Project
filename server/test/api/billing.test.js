const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { useApi, call, newUser, mails, resend, mailTo, stripe } = require('./helpers');

useApi();

let eventNo = 0;

function send(type, object, id = `evt_${++eventNo}`) {
  const payload = JSON.stringify({ id, object: 'event', type, data: { object } });
  const signature = stripe.api.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET });
  return call('POST', '/billing/webhook', { body: payload, headers: { 'stripe-signature': signature } });
}

async function subscriber(status = 'active') {
  const user = await newUser();
  await user.post('/billing/checkout');
  const { stripeCustomerId } = await user.load();
  const subscription = stripe.addSubscription(stripeCustomerId, status);
  await send('customer.subscription.created', subscription);
  return { user, subscription, customer: stripeCustomerId };
}

const planOf = async (user) => (await user.get('/billing/status')).body.plan;
const openPages = (customer) =>
  [...stripe.state.sessions.values()].filter((s) => s.customer === customer && s.status === 'open').length;

describe('checkout', () => {
  test('two clicks at once get one customer', async () => {
    const user = await newUser();
    const results = await Promise.all([user.post('/billing/checkout'), user.post('/billing/checkout')]);
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200],
    );
    assert.equal([...stripe.state.customers.values()].filter((c) => c.email === user.email).length, 1);
  });

  test('a new checkout closes the older page', async () => {
    const user = await newUser();
    await user.post('/billing/checkout');
    await user.post('/billing/checkout');
    assert.equal(openPages((await user.load()).stripeCustomerId), 1);
  });

  test('refuses a second subscription and repairs a missed event', async () => {
    const user = await newUser();
    await user.post('/billing/checkout');
    stripe.addSubscription((await user.load()).stripeCustomerId);
    assert.equal(await planOf(user), 'free');
    assert.equal((await user.post('/billing/checkout')).status, 409);
    assert.equal(await planOf(user), 'premium');
  });

  test('refuses while an unpaid subscription still exists', async () => {
    const { user } = await subscriber('unpaid');
    assert.equal(await planOf(user), 'free');
    const res = await user.post('/billing/checkout');
    assert.equal(res.status, 409);
    assert.match(res.body.message, /Update your card/);
  });
});

describe('customer portal', () => {
  test('needs a billing account', async () => {
    assert.equal((await (await newUser()).post('/billing/portal')).status, 400);
    const { user } = await subscriber();
    assert.equal((await user.post('/billing/portal')).body.url, 'https://portal.stripe.test');
  });

  test('can open the cancel page only once', async () => {
    const { user, subscription } = await subscriber();
    assert.equal((await user.post('/billing/portal', { flow: 'cancel' })).status, 200);
    subscription.cancel_at_period_end = true;
    await send('customer.subscription.updated', subscription);
    assert.equal((await user.post('/billing/portal', { flow: 'cancel' })).status, 400);
    assert.equal(await planOf(user), 'premium');
  });
});

describe('webhook', () => {
  test('refuses a wrong signature', async () => {
    const res = await call('POST', '/billing/webhook', { body: '{}', headers: { 'stripe-signature': 'wrong' } });
    assert.equal(res.status, 400);
  });

  test('Premium starts and ends with the subscription', async () => {
    const { user, subscription } = await subscriber();
    assert.equal(await planOf(user), 'premium');
    subscription.status = 'canceled';
    await send('customer.subscription.deleted', subscription);
    assert.equal(await planOf(user), 'free');
  });

  test('a duplicate subscription is cancelled and does not touch Premium', async () => {
    const { user, subscription, customer } = await subscriber();
    const duplicate = stripe.addSubscription(customer);
    await send('customer.subscription.created', duplicate);
    assert.equal(duplicate.status, 'canceled');
    await send('customer.subscription.deleted', duplicate);
    assert.equal((await user.load()).stripeSubscriptionId, subscription.id);
    assert.equal(await planOf(user), 'premium');
  });

  test('a failed payment gives 3 days and one email per invoice', async () => {
    const { user, subscription, customer } = await subscriber();
    subscription.status = 'past_due';
    await send('customer.subscription.updated', subscription);
    const invoice = { id: 'in_1', customer, billing_reason: 'subscription_cycle' };
    await send('invoice.payment_failed', invoice);
    await send('invoice.payment_failed', invoice);
    await mailTo(user.email, 'payment failed');
    assert.equal(mails.filter((m) => m.subject.includes('payment failed')).length, 1);
    assert.equal(await planOf(user), 'premium');

    const saved = await user.load();
    assert.ok(Math.abs(saved.graceUntil - Date.now() - 3 * 86400000) < 60000);
    saved.graceUntil = new Date(Date.now() - 1000);
    await saved.save();
    assert.equal(await planOf(user), 'free');
  });

  test('a failed first payment gives nothing', async () => {
    const user = await newUser();
    await user.post('/billing/checkout');
    await send('invoice.payment_failed', {
      id: 'in_2',
      customer: (await user.load()).stripeCustomerId,
      billing_reason: 'subscription_create',
    });
    assert.equal(await planOf(user), 'free');
  });

  test('an event is handled again when the first try failed', async () => {
    const user = await newUser();
    await user.post('/billing/checkout');
    const subscription = stripe.addSubscription((await user.load()).stripeCustomerId);
    stripe.state.failNext = new Error('Stripe is down');
    assert.equal((await send('customer.subscription.created', subscription, 'evt_retry')).status, 500);
    assert.equal((await send('customer.subscription.created', subscription, 'evt_retry')).status, 200);
    assert.equal(await planOf(user), 'premium');
    assert.equal((await send('customer.subscription.created', subscription, 'evt_retry')).body.duplicate, true);
  });

  test('a failed email does not fail the event', async () => {
    const { user, customer } = await subscriber();
    resend.fail = true;
    const res = await send('invoice.payment_failed', { id: 'in_3', customer, billing_reason: 'subscription_cycle' });
    assert.equal(res.status, 200);
    assert.equal(await planOf(user), 'premium');
  });
});
