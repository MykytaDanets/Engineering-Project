const express = require('express');
const User = require('../models/User');
const ProcessedEvent = require('../models/ProcessedEvent');
const stripe = require('../utils/stripe');
const { sendPaymentFailed } = require('../utils/notifications');
const { graceEnd, findUser, syncSubscription } = require('../utils/subscriptions');

const router = express.Router();

//Stripe retries a failed payment several times, one email per invoice is enough
async function emailPaymentFailed(userId, invoiceId) {
  const user = await User.findOneAndUpdate(
    { _id: userId, failedInvoiceId: { $ne: invoiceId } },
    { $set: { failedInvoiceId: invoiceId } },
    { returnDocument: 'after' }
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
      if (obj.billing_reason === 'subscription_create') break;//first payment, there is no Premium to keep yet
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

// POST /api/billing/webhook
router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  let event;
  try {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is not configured in .env');
    event = stripe().webhooks.constructEvent(req.body, req.headers['stripe-signature'], secret);
  } catch (err) {
    console.error('Stripe webhook rejected:', err.message);
    return res.status(400).json({ message: `Webhook error: ${err.message}` });
  }

  try {
    await ProcessedEvent.create({ eventId: event.id, type: event.type });
  } catch (err) {
    if (err.code === 11000) return res.json({ received: true, duplicate: true });
    return res.status(500).json({ message: err.message });
  }

  try {
    await handleEvent(event);
    res.json({ received: true });
  } catch (err) {
    await ProcessedEvent.deleteOne({ eventId: event.id });
    console.error(`Stripe webhook ${event.type} failed:`, err.message);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
