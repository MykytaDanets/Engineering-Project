const User = require('../models/User');
const stripe = require('./stripe');
const { GRACE_DAYS } = require('../config/plans');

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
    return;//news about an old or duplicate subscription must not change Premium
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

module.exports = { liveSubscription, closeOpenCheckouts, graceEnd, findUser, syncSubscription };
