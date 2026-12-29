const bcrypt = require('bcrypt');
const User = require('../models/User');
const { ApiError, assertValid } = require('../utils/apiError');
const { isText, isEmail } = require('../utils/validate');
const { signToken, passwordError, hashToken } = require('../utils/session');
const { emailEnabled } = require('../integrations/email');
const { sendTokenEmail } = require('./accountEmails');
const { disconnectUser } = require('./realtime');

const SALT_ROUNDS = 10;
const MAX_NAME = 80;
const NO_USER_HASH = bcrypt.hashSync('no such user', SALT_ROUNDS); //so a missing account takes as long to check as a wrong password

const session = (user) => ({ token: signToken(user), user: { id: user._id, name: user.name, email: user.email } });

const sendInBackground = (kind, user) =>
  sendTokenEmail(kind, user).catch((err) => console.error(`Email (${kind}) failed:`, err.message));

async function register({ name, email, password }) {
  if (!isText(name, MAX_NAME)) throw new ApiError(400, `Enter a name of up to ${MAX_NAME} characters`);
  if (!isEmail(email)) throw new ApiError(400, 'Enter a valid email');
  assertValid(passwordError(password));
  if (await User.findOne({ email })) throw new ApiError(409, 'Email already in use');

  const user = await User.create({
    name,
    email,
    password: await bcrypt.hash(password, SALT_ROUNDS),
    emailVerified: emailEnabled() ? false : undefined,
  });
  if (emailEnabled()) sendInBackground('verify', user);
  return session(user);
}

async function login({ email, password }) {
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw new ApiError(400, 'Email and password are required');
  }
  const user = await User.findOne({ email });
  const match = await bcrypt.compare(password, user?.password ?? NO_USER_HASH);
  if (!user || !match) throw new ApiError(401, 'Invalid credentials');
  return session(user);
}

async function verifyEmail(token) {
  if (typeof token !== 'string') throw new ApiError(400, 'The link is not complete');
  //the token stays valid until it expires, so opening the link twice is fine
  const user = await User.findOneAndUpdate(
    { 'verifyToken.hash': hashToken(token), 'verifyToken.expires': { $gt: new Date() } },
    { $set: { emailVerified: true } },
  );
  if (!user) throw new ApiError(400, 'This link has expired or was replaced by a newer one.');
}

async function resendVerification(user) {
  if (!emailEnabled()) throw new ApiError(503, 'Emails are not set up on the server.');
  let sent;
  try {
    sent = await sendTokenEmail('verify', user);
  } catch (err) {
    console.error('Verification email failed:', err.message);
    throw new ApiError(502, 'The email could not be sent. Try again later.');
  }
  if (!sent) throw new ApiError(429, 'Just sent. Wait a minute before trying again.');
}

//says nothing about whether the account exists
async function forgotPassword(email) {
  if (!isEmail(email)) throw new ApiError(400, 'Enter a valid email');
  if (!emailEnabled()) throw new ApiError(503, 'Emails are not set up on the server.');
  const user = await User.findOne({ email });
  if (user) sendInBackground('reset', user);
}

async function resetPassword({ token, password }) {
  if (typeof token !== 'string') throw new ApiError(400, 'The link is not complete');
  assertValid(passwordError(password));
  const hashed = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.findOneAndUpdate(
    { 'resetToken.hash': hashToken(token), 'resetToken.expires': { $gt: new Date() } },
    { $set: { password: hashed, emailVerified: true }, $inc: { tokenVersion: 1 }, $unset: { resetToken: 1 } },
  );
  if (!user) throw new ApiError(400, 'This link has expired or was already used. Ask for a new one.');
  disconnectUser(user._id);
  return user.email;
}

async function checkPassword(user, password, message) {
  if (typeof password !== 'string' || !password) throw new ApiError(400, 'Enter your password');
  if (!(await bcrypt.compare(password, user.password))) throw new ApiError(403, message);
}

//returns a new token for this device, the other ones are signed out
async function changePassword(user, { currentPassword, newPassword }, socketId) {
  assertValid(passwordError(newPassword));
  await checkPassword(user, currentPassword, 'Wrong current password');
  const updated = await User.findByIdAndUpdate(
    user._id,
    { $set: { password: await bcrypt.hash(newPassword, SALT_ROUNDS) }, $inc: { tokenVersion: 1 }, $unset: { resetToken: 1 } },
    { returnDocument: 'after' },
  );
  disconnectUser(user._id, socketId);
  return signToken(updated);
}

module.exports = {
  register,
  login,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  checkPassword,
  changePassword,
};
