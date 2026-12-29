const User = require('../models/User');
const { newEmailToken } = require('../utils/session');
const { sendVerifyEmail, sendPasswordReset } = require('./notifications');

const HOUR_MS = 3600000;
const RESEND_AFTER_MS = 60000;

const KINDS = {
  verify: { field: 'verifyToken', validMs: 48 * HOUR_MS, send: sendVerifyEmail },
  reset: { field: 'resetToken', validMs: HOUR_MS, send: sendPasswordReset },
};

//false if the last email was sent less than a minute ago
async function sendTokenEmail(kind, user) {
  const { field, validMs, send } = KINDS[kind];
  const { token, hash } = newEmailToken();
  const now = Date.now();

  const { modifiedCount } = await User.updateOne(
    {
      _id: user._id,
      $or: [{ [`${field}.sentAt`]: { $exists: false } }, { [`${field}.sentAt`]: { $lt: new Date(now - RESEND_AFTER_MS) } }],
    },
    { $set: { [field]: { hash, expires: new Date(now + validMs), sentAt: new Date(now) } } },
  );
  if (!modifiedCount) return false;

  try {
    await send(user, token);
  } catch (err) {
    await User.updateOne({ _id: user._id }, { $unset: { [field]: 1 } });
    throw err;
  }
  return true;
}

module.exports = { sendTokenEmail };
