const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const MINUTE = 60000;

//Render sits behind Cloudflare, which sets this header itself. X-Forwarded-For can be faked by the visitor
const clientIp = (req) => ipKeyGenerator(req.get('cf-connecting-ip') || req.ip);
const byIp = (req) => clientIp(req);
const byUser = (req) => String(req.userId);
const accountKey = (email) => String(email).trim().toLowerCase().slice(0, 254);
const byEmail = (req) => accountKey(req.body.email);

function limiter({ minutes, limit, key, message, failedOnly = false }) {
  return rateLimit({
    windowMs: minutes * MINUTE,
    limit,
    keyGenerator: key,
    skipSuccessfulRequests: failedOnly,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    validate: { xForwardedForHeader: false }, //see clientIp
    message: { message, code: 'TOO_MANY_REQUESTS' },
  });
}

const TRY_LATER = 'Too many attempts. Try again in 15 minutes.';

const loginAccount = limiter({
  minutes: 15,
  limit: 10,
  key: byEmail,
  failedOnly: true,
  message: `${TRY_LATER} You can also reset your password.`,
});

module.exports = {
  login: [limiter({ minutes: 15, limit: 50, key: byIp, failedOnly: true, message: TRY_LATER }), loginAccount],
  unlockLogin: (email) => loginAccount.resetKey(accountKey(email)),
  register: limiter({
    minutes: 60,
    limit: 20,
    key: byIp,
    message: 'Too many new accounts from this network. Try again in an hour.',
  }),
  forgotPassword: limiter({ minutes: 60, limit: 10, key: byIp, message: 'Too many requests. Try again in an hour.' }),
  emailLink: limiter({ minutes: 15, limit: 30, key: byIp, failedOnly: true, message: TRY_LATER }),
  passwordCheck: limiter({ minutes: 15, limit: 10, key: byUser, failedOnly: true, message: TRY_LATER }),
  scan: limiter({ minutes: 60, limit: 30, key: byUser, message: 'That is a lot of receipts. Try again in an hour.' }),
  signedIn: limiter({ minutes: 1, limit: 300, key: byUser, message: 'Too many requests. Wait a minute.' }),
  promoClick: limiter({ minutes: 1, limit: 30, key: byIp, message: 'Too many clicks. Try again in a minute.' }),
};
