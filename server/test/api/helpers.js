const http = require('node:http');
const path = require('node:path');
const { before, after, beforeEach } = require('node:test');
const mongoose = require('mongoose');
const axios = require('axios');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createFakeStripe } = require('./fakeStripe');

function replaceModule(name, exports) {
  const filename = path.join(__dirname, '../../integrations', name);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
}

Object.assign(process.env, {
  JWT_SECRET: 'test-secret',
  CLIENT_URL: 'https://app.test',
  STRIPE_PRICE_ID: 'price_test',
  STRIPE_WEBHOOK_SECRET: 'whsec_test',
  RESEND_API_KEY: 'test',
  SPOONACULAR_API_KEY: 'test',
  JOB_SECRET: 'job-secret',
});

const stripe = createFakeStripe();
replaceModule('stripe.js', () => stripe.api);

const line = (text, name) => ({ text, name, quantity: 1, unit: 'pcs', category: 'Other', price: 5, isFood: true });
const reader = { aiFails: false };
replaceModule('gemini.js', {
  readReceiptWithAi: async () => {
    if (reader.aiFails) throw new Error('overloaded');
    return { store: 'Lidl', date: '', total: 5, lines: [{ ...line('SER GOUDA', 'gouda'), source: 'ai' }] };
  },
});
replaceModule('ocr.js', {
  readReceiptWithOcr: async () => ({
    store: 'Lidl',
    date: '',
    total: 5,
    lines: [{ ...line('SER GOUOA', 'ser gouoa'), source: 'ocr' }],
  }),
});

//nothing in the tests may reach the internet
const mails = [];
const resend = { fail: false };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options);
  if (!String(url).startsWith('https://api.resend.com')) throw new Error(`Unexpected request to ${url}`);
  if (resend.fail) return new Response('{}', { status: 500 });
  mails.push(JSON.parse(options.body));
  return Response.json({ id: 'mail' });
};

const spoonacular = { recipes: [], searches: 0 };
axios.get = async (url) => {
  if (url.includes('complexSearch')) {
    spoonacular.searches++;
    return { data: { results: spoonacular.recipes } };
  }
  return { data: spoonacular.recipes };
};

const app = require('../../app');
const User = require('../../models/User');

let mongo;
let server;
let base;
let ip = 0;

function useApi() {
  before(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
    server = http.createServer(app).listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}/api`;
  });

  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
    mails.length = 0;
    resend.fail = false;
    reader.aiFails = false;
    Object.assign(spoonacular, { recipes: [], searches: 0 });
  });

  after(async () => {
    server.closeAllConnections();
    server.close();
    await mongoose.disconnect();
    await mongo.stop();
  });
}

//every request comes from a new address unless the test is about limits
async function call(method, url, { token, body, headers, from } = {}) {
  const res = await fetch(base + url, {
    method,
    redirect: 'manual',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': from ?? `10.0.${Math.floor(++ip / 250)}.${ip % 250}`,
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: typeof body === 'string' ? body : body && JSON.stringify(body),
  });
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* redirects have no JSON */
  }
  return { status: res.status, body: data, headers: res.headers };
}

async function scanPhoto(token) {
  const form = new FormData();
  form.append('photo', new Blob(['photo'], { type: 'image/jpeg' }), 'receipt.jpg');
  const res = await fetch(`${base}/receipts/scan`, { method: 'POST', body: form, headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.json() };
}

const PASSWORD = 'secret123';
let userNo = 0;

async function newUser({ premium = false, verified = true, ...fields } = {}) {
  const email = `user${++userNo}@example.com`;
  const { body } = await call('POST', '/auth/register', { body: { name: `User ${userNo}`, email, password: PASSWORD } });
  await mailTo(email, 'Confirm'); //sent in the background, must not turn up later in a test
  await User.updateOne(
    { _id: body.user.id },
    { $set: { emailVerified: verified, ...(premium && { subscriptionStatus: 'active' }), ...fields } },
  );
  const as = (method) => (url, data) => call(method, url, { token: body.token, body: data });
  return {
    id: body.user.id,
    email,
    token: body.token,
    get: as('GET'),
    post: as('POST'),
    put: as('PUT'),
    patch: as('PATCH'),
    delete: as('DELETE'),
    setTokenAge: (field, seconds) =>
      User.updateOne({ _id: body.user.id }, { $set: { [`${field}.sentAt`]: new Date(Date.now() - seconds * 1000) } }),
    load: () => User.findById(body.user.id).select('+resetToken +verifyToken'),
  };
}

async function mailTo(email, subject) {
  for (let i = 0; i < 100; i++) {
    const mail = mails.find((m) => m.to[0] === email && m.subject.includes(subject));
    if (mail) return mail;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`No "${subject}" email to ${email}`);
}

const tokenIn = (mail) => mail.text.match(/token=([a-f0-9]+)/)[1];
const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const food = (name, extra = {}) => ({ name, quantity: 1, unit: 'pcs', category: 'Other', ...extra });

const rawRecipe = (id, ingredients, extra = {}) => ({
  id,
  title: `Recipe ${id}`,
  image: 'https://img.test/a.jpg',
  servings: 1,
  readyInMinutes: 20,
  summary: '',
  instructions: 'Cook.',
  extendedIngredients: ingredients.map(([name, amount, unit, aisle = 'Produce']) => ({
    name,
    amount,
    unit,
    aisle,
    original: name,
  })),
  ...extra,
});

module.exports = {
  useApi,
  call,
  scanPhoto,
  reader,
  newUser,
  mails,
  resend,
  mailTo,
  tokenIn,
  stripe,
  spoonacular,
  rawRecipe,
  food,
  inDays,
  PASSWORD,
};
