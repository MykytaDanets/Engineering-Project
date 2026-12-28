const express = require('express');
const bcrypt = require('bcrypt');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const limits = require('../middleware/limits');
const { isText, isEmail } = require('../utils/validate');
const { signToken, passwordError, hashToken } = require('../utils/session');
const { sendTokenEmail } = require('../utils/accountEmails');
const { emailEnabled } = require('../utils/email');
const { disconnectUser } = require('../utils/realtime');
const { exportData, deleteAccount } = require('../utils/account');

const router = express.Router();

const SALT_ROUNDS = 10;
const MAX_NAME = 80;
const NO_USER_HASH = bcrypt.hashSync('no such user', SALT_ROUNDS);//so a missing account takes as long to check as a wrong password

// POST /api/auth/register
router.post('/register', limits.register, async (req, res) => {
  const { name, email, password } = req.body;

  if (!isText(name, MAX_NAME)) return res.status(400).json({ message: `Enter a name of up to ${MAX_NAME} characters` });
  if (!isEmail(email)) return res.status(400).json({ message: 'Enter a valid email' });
  const error = passwordError(password);
  if (error) return res.status(400).json({ message: error });

  try {
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: 'Email already in use' });
    }

    const hashed = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await User.create({ name, email, password: hashed, emailVerified: emailEnabled() ? false : undefined });
    if (emailEnabled()) sendTokenEmail('verify', user).catch((err) => console.error('Verification email failed:', err.message));

    const token = signToken(user);
    res.status(201).json({ token, user: { id: user._id, name: user.name, email: user.email } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/login
router.post('/login', limits.login, async (req, res) => {
  const { email, password } = req.body;

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  try {
    const user = await User.findOne({ email });
    const match = await bcrypt.compare(password, user?.password ?? NO_USER_HASH);
    if (!user || !match) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = signToken(user);
    res.json({ token, user: { id: user._id, name: user.name, email: user.email } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/verify-email
router.post('/verify-email', limits.emailLink, async (req, res) => {
  const { token } = req.body ?? {};
  if (typeof token !== 'string') return res.status(400).json({ message: 'The link is not complete' });
  try {
    //the token stays valid until it expires, so opening the link twice is fine
    const user = await User.findOneAndUpdate(
      { 'verifyToken.hash': hashToken(token), 'verifyToken.expires': { $gt: new Date() } },
      { $set: { emailVerified: true } }
    );
    if (!user) return res.status(400).json({ message: 'This link has expired or was replaced by a newer one.' });
    res.json({ verified: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/resend-verification
router.post('/resend-verification', authMiddleware, async (req, res) => {
  if (req.account.emailVerified !== false) return res.json({ verified: true });
  if (!emailEnabled()) return res.status(503).json({ message: 'Emails are not set up on the server.' });
  try {
    if (!(await sendTokenEmail('verify', req.account))) return res.status(429).json({ message: 'Just sent. Wait a minute before trying again.' });
    res.json({ sent: true });
  } catch (err) {
    console.error('Verification email failed:', err.message);
    res.status(502).json({ message: 'The email could not be sent. Try again later.' });
  }
});

// POST /api/auth/forgot-password  – same answer whether the account exists or not
router.post('/forgot-password', limits.forgotPassword, async (req, res) => {
  const { email } = req.body ?? {};
  if (!isEmail(email)) return res.status(400).json({ message: 'Enter a valid email' });
  if (!emailEnabled()) return res.status(503).json({ message: 'Emails are not set up on the server.' });
  try {
    const user = await User.findOne({ email });
    if (user) sendTokenEmail('reset', user).catch((err) => console.error('Password reset email failed:', err.message));
    res.json({ sent: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', limits.emailLink, async (req, res) => {
  const { token, password } = req.body ?? {};
  if (typeof token !== 'string') return res.status(400).json({ message: 'The link is not complete' });
  const error = passwordError(password);
  if (error) return res.status(400).json({ message: error });
  try {
    const hashed = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await User.findOneAndUpdate(
      { 'resetToken.hash': hashToken(token), 'resetToken.expires': { $gt: new Date() } },
      { $set: { password: hashed, emailVerified: true }, $inc: { tokenVersion: 1 }, $unset: { resetToken: 1 } }
    );
    if (!user) return res.status(400).json({ message: 'This link has expired or was already used. Ask for a new one.' });
    limits.unlockLogin(user.email);
    disconnectUser(user._id);
    res.json({ reset: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/change-password
router.post('/change-password', authMiddleware, limits.passwordCheck, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  const error = passwordError(newPassword);
  if (typeof currentPassword !== 'string') return res.status(400).json({ message: 'Enter your current password' });
  if (error) return res.status(400).json({ message: error });
  try {
    if (!(await bcrypt.compare(currentPassword, req.account.password))) return res.status(403).json({ message: 'Wrong current password' });
    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: { password: await bcrypt.hash(newPassword, SALT_ROUNDS) }, $inc: { tokenVersion: 1 }, $unset: { resetToken: 1 } },
      { returnDocument: 'after' }
    );
    disconnectUser(user._id, req.get('x-socket-id'));
    res.json({ token: signToken(user) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/auth/me  – returns current user (protected)
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PATCH /api/auth/me
router.patch('/me', authMiddleware, async (req, res) => {
  if (typeof req.body.emailReminders !== 'boolean') return res.status(400).json({ message: 'Nothing to update' });
  try {
    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: { emailReminders: req.body.emailReminders } },
      { returnDocument: 'after' }
    ).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/auth/me/export
router.get('/me/export', authMiddleware, async (req, res) => {
  try {
    const data = await exportData(req.userId);
    if (!data) return res.status(404).json({ message: 'User not found' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/auth/me
router.delete('/me', authMiddleware, limits.passwordCheck, async (req, res) => {
  const { password } = req.body ?? {};
  if (typeof password !== 'string' || !password) return res.status(400).json({ message: 'Enter your password' });
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!(await bcrypt.compare(password, user.password))) return res.status(403).json({ message: 'Wrong password' });
    await deleteAccount(user);
    res.json({ deleted: true });
  } catch (err) {
    console.error('Account deletion failed:', err.message);
    res.status(500).json({ message: 'Your account could not be deleted completely. Try again.' });
  }
});

module.exports = router;
