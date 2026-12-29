const User = require('../models/User');
const ProcessedEvent = require('../models/ProcessedEvent');
const stripe = require('../integrations/stripe');
const { clientUrl } = require('../integrations/email');
const { GRACE_DAYS } = require('../config/plans');
const { ApiError } = require('../utils/apiError');
const { ownPremium } = require('../utils/plan');
const { sendPaymentFailed } = require('./notifications');

//still exist in Stripe and can take money, also when Premium is paused by a failed payment
const LIVE = ['active', 'trialing', 'past_due', 'unpaid', 'paused'];

const isLive = (subscription) => LIVE.includes(subscription.status);

async function liveSubscription(customerId) {
  const { data } = await stripe().subscriptions.list({ customer: customerId, status: 'all', limit: 100 });
  return data.find(isLive) ?? null;
}

//a checkout left open in another tab could be paid as well
async function closeOpenCheckouts(customerId) {
  const { data } = await stripe().checkout.sessions.list({ customer: customerId, status: 'open', limit: 100 });
  await Promise.all(data.map((s) => stripe().checkout.sessions.expire(s.id)));
}

//true if the user has a different subscription that is still running
async function hasOtherLive(user, subscriptionId) {
  if (!user.stripeSubscriptionId || user.stripeSubscriptionId === subscriptionId) return false;
  try {
    return isLive(await stripe().subscriptions.retrieve(user.stripeSubscriptionId));
  } catch (err) {
    if (err.code === 'resource_missing') return false;
    throw err;
  }
}

const graceEnd = () => new Date(Date.now() + GRACE_DAYS * 24 * 60 * 60 * 1000);

async function findUser(customerId, userId) {
  const user = await User.findOne({ stripeCustomerId: customerId });
  if (user) return user;
  return userId ? User.findById(userId) : null;
}

async function syncSubscription(subscriptionId) {
  const sub = await stripe().subscriptions.retrieve(subscriptionId);
  const user = await findUser(sub.customer, sub.metadata?.userId);
  if (!user) return;

  if (await hasOtherLive(user, sub.id)) {
    if (isLive(sub)) {
      await stripe().subscriptions.cancel(sub.id);
      console.error(`Cancelled duplicate subscription ${sub.id} of user ${user._id}, refund its payment in Stripe`);
    }
    return; //news about an old or duplicate subscription must not change Premium
  }

  const periodEnd = sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end;

  user.stripeCustomerId = sub.customer;
  user.stripeSubscriptionId = sub.id;
  user.subscriptionStatus = sub.status;
  user.currentPeriodEnd = periodEnd ? new Date(periodEnd * 1000) : null;
  user.cancelAtPeriodEnd = Boolean(sub.cancel_at_period_end || sub.cancel_at);

  if (sub.status === 'active' || sub.status === 'trialing') {
    user.graceUntil = null;
  } else if (sub.status === 'past_due' && !user.graceUntil) {
    user.graceUntil = graceEnd();
  } else if (sub.status === 'canceled' || sub.status === 'unpaid') {
    user.graceUntil = null;
  }

  await user.save();
}

async function ensureCustomer(user) {
  if (user.stripeCustomerId) return;
  const customer = await stripe().customers.create(
    {
      email: user.email,
      name: user.name,
      metadata: { userId: user._id.toString() },
    },
    { idempotencyKey: `customer-${user._id}` },
  ); //two clicks at once get the same customer
  user.stripeCustomerId = customer.id;
  await user.save();
}

async function assertNoSubscription(user) {
  const existing = await liveSubscription(user.stripeCustomerId);
  if (!existing) return;
  await syncSubscription(existing.id); //in case its webhook got lost
  throw new ApiError(
    409,
    ['active', 'trialing'].includes(existing.status)
      ? 'You already have a subscription. Refresh the page to see it.'
      : 'Your last payment failed. Update your card under "Billing history" to get Premium back.',
  );
}

//returns the address of the Stripe page
async function startCheckout(user) {
  const priceId = process.env.STRIPE_PRICE_ID;
  if (!priceId) throw new ApiError(503, 'STRIPE_PRICE_ID is not configured in .env');
  if (ownPremium(user)) throw new ApiError(400, 'You already have Premium.');

  await ensureCustomer(user);
  await assertNoSubscription(user);
  await closeOpenCheckouts(user.stripeCustomerId);

  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer: user.stripeCustomerId,
    client_reference_id: user._id.toString(),
    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: { metadata: { userId: user._id.toString() } },
    success_url: `${clientUrl()}/billing/success`,
    cancel_url: `${clientUrl()}/pricing?canceled=1`,
  });
  return session.url;
}

function cancelFlow(user) {
  if (!user.stripeSubscriptionId || user.cancelAtPeriodEnd) throw new ApiError(400, 'There is no active subscription to cancel.');
  return {
    type: 'subscription_cancel',
    subscription_cancel: { subscription: user.stripeSubscriptionId },
    after_completion: {
      type: 'redirect',
      redirect: { return_url: `${clientUrl()}/pricing?subscription=canceled` },
    },
  };
}

async function openPortal(user, flow) {
  if (!user.stripeCustomerId) throw new ApiError(400, 'No billing account yet – upgrade first.');
  const session = await stripe().billingPortal.sessions.create({
    customer: user.stripeCustomerId,
    return_url: `${clientUrl()}/pricing`,
    ...(flow === 'cancel' && { flow_data: cancelFlow(user) }),
  });
  return session.url;
}

//Stripe retries a failed payment several times, one email per invoice is enough
async function emailPaymentFailed(userId, invoiceId) {
  const user = await User.findOneAndUpdate(
    { _id: userId, failedInvoiceId: { $ne: invoiceId } },
    { $set: { failedInvoiceId: invoiceId } },
    { returnDocument: 'after' },
  );
  if (!user) return;
  try {
    await sendPaymentFailed(user);
  } catch (err) {
    console.error('Payment failed email not sent:', err.message);
    await User.updateOne({ _id: userId }, { $unset: { failedInvoiceId: 1 } });
  }
}

async function handleEvent(event) {
  const obj = event.data.object;

  switch (event.type) {
    case 'checkout.session.completed':
      if (obj.mode === 'subscription' && obj.subscription) {
        await syncSubscription(obj.subscription);
      }
      break;

    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await syncSubscription(obj.id);
      break;

    case 'invoice.payment_failed': {
      if (obj.billing_reason === 'subscription_create') break; //first payment, there is no Premium to keep yet
      const user = await findUser(obj.customer);
      if (!user) break;
      if (!user.graceUntil) {
        user.graceUntil = graceEnd();
        await user.save();
      }
      if (user.graceUntil > new Date()) await emailPaymentFailed(user._id, obj.id);
      break;
    }

    case 'invoice.paid': {
      const user = await findUser(obj.customer);
      if (user && user.graceUntil) {
        user.graceUntil = null;
        await user.save();
      }
      break;
    }

    default:
      break;
  }
}

function readEvent(rawBody, signature) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new ApiError(503, 'STRIPE_WEBHOOK_SECRET is not configured in .env');
  try {
    return stripe().webhooks.constructEvent(rawBody, signature, secret);
  } catch (err) {
    console.error('Stripe webhook rejected:', err.message);
    throw new ApiError(400, 'Invalid signature');
  }
}

//saved as done only after it is handled, so Stripe sends it again if the server stops halfway. Handling twice is safe
async function handleWebhook(rawBody, signature) {
  const event = readEvent(rawBody, signature);
  if (await ProcessedEvent.exists({ eventId: event.id })) return { received: true, duplicate: true };
  await handleEvent(event);
  await ProcessedEvent.updateOne({ eventId: event.id }, { $setOnInsert: { type: event.type } }, { upsert: true });
  return { received: true };
}

module.exports = { startCheckout, openPortal, handleWebhook };
