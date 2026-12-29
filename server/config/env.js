//without these the server can't work at all
const REQUIRED = ['MONGO_URI', 'JWT_SECRET'];

//without these only a part of the app is switched off
const OPTIONAL = {
  SPOONACULAR_API_KEY: 'recipes',
  STRIPE_SECRET_KEY: 'payments',
  STRIPE_PRICE_ID: 'checkout',
  STRIPE_WEBHOOK_SECRET: 'Premium after a payment',
  GEMINI_API_KEY: 'AI receipt scans (basic reading still works)',
  RESEND_API_KEY: 'emails',
  JOB_SECRET: 'expiry reminder job',
};

const MIN_SECRET = 32;

function checkEnv(env = process.env) {
  const missing = REQUIRED.filter((name) => !env[name]);
  const warnings = Object.entries(OPTIONAL)
    .filter(([name]) => !env[name])
    .map(([name, feature]) => `${name} is not set, switched off: ${feature}`);
  if (env.JWT_SECRET && env.JWT_SECRET.length < MIN_SECRET)
    warnings.push(`JWT_SECRET is short, use at least ${MIN_SECRET} random characters`);
  if (env.NODE_ENV === 'production' && !env.CLIENT_URL) missing.push('CLIENT_URL');
  return { missing, warnings };
}

module.exports = { checkEnv };
