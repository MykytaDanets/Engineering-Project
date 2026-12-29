const Stripe = require('stripe');

const missing = () => Object.assign(new Error('No such object'), { code: 'resource_missing' });

//keeps customers, subscriptions and checkout pages in memory, signatures are checked by the real library
function createFakeStripe() {
  let next = 1;
  const id = (prefix) => `${prefix}_${next++}`;
  const state = { customers: new Map(), subscriptions: new Map(), sessions: new Map(), failNext: null };
  const idempotent = new Map();

  function get(map, key) {
    if (state.failNext) {
      const error = state.failNext;
      state.failNext = null;
      throw error;
    }
    if (!map.has(key)) throw missing();
    return map.get(key);
  }

  const api = {
    customers: {
      create: async (data, { idempotencyKey } = {}) => {
        if (idempotent.has(idempotencyKey)) return idempotent.get(idempotencyKey);
        const customer = { ...data, id: id('cus') };
        state.customers.set(customer.id, customer);
        idempotent.set(idempotencyKey, customer);
        return customer;
      },
      del: async (key) => {
        get(state.customers, key);
        state.customers.delete(key);
        for (const sub of state.subscriptions.values()) if (sub.customer === key) sub.status = 'canceled';
      },
    },
    subscriptions: {
      retrieve: async (key) => get(state.subscriptions, key),
      list: async ({ customer }) => ({ data: [...state.subscriptions.values()].filter((s) => s.customer === customer) }),
      cancel: async (key) => Object.assign(get(state.subscriptions, key), { status: 'canceled' }),
    },
    checkout: {
      sessions: {
        create: async (data) => {
          const session = { ...data, id: id('cs'), status: 'open', url: 'https://checkout.stripe.test' };
          state.sessions.set(session.id, session);
          return session;
        },
        list: async ({ customer, status }) => ({
          data: [...state.sessions.values()].filter((s) => s.customer === customer && s.status === status),
        }),
        expire: async (key) => Object.assign(get(state.sessions, key), { status: 'expired' }),
      },
    },
    billingPortal: { sessions: { create: async () => ({ url: 'https://portal.stripe.test' }) } },
    webhooks: new Stripe('sk_test_fake').webhooks,
  };

  function addSubscription(customer, status = 'active') {
    const subscription = { id: id('sub'), customer, status, metadata: {}, items: { data: [{ current_period_end: 1893456000 }] } };
    state.subscriptions.set(subscription.id, subscription);
    return subscription;
  }

  return { api, state, addSubscription };
}

module.exports = { createFakeStripe };
