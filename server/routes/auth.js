const express = require('express');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const limits = require('../middleware/limits');
const auth = require('../services/auth');
const { exportData, deleteAccount } = require('../services/account');
const { ApiError } = require('../utils/apiError');

const router = express.Router();

// POST /api/auth/register
router.post('/register', limits.register, async (req, res) => {
  res.status(201).json(await auth.register(req.body));
});

// POST /api/auth/login
router.post('/login', limits.login, async (req, res) => {
  res.json(await auth.login(req.body));
});

// POST /api/auth/verify-email
router.post('/verify-email', limits.emailLink, async (req, res) => {
  await auth.verifyEmail(req.body.token);
  res.json({ verified: true });
});

// POST /api/auth/resend-verification
router.post('/resend-verification', authMiddleware, async (req, res) => {
  if (req.account.emailVerified !== false) return res.json({ verified: true });
  await auth.resendVerification(req.account);
  res.json({ sent: true });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', limits.forgotPassword, async (req, res) => {
  await auth.forgotPassword(req.body.email);
  res.json({ sent: true });
});

// POST /api/auth/reset-password
router.post('/reset-password', limits.emailLink, async (req, res) => {
  limits.unlockLogin(await auth.resetPassword(req.body));
  res.json({ reset: true });
});

// POST /api/auth/change-password
router.post('/change-password', authMiddleware, limits.passwordCheck, async (req, res) => {
  res.json({ token: await auth.changePassword(req.account, req.body, req.get('x-socket-id')) });
});

// GET /api/auth/me
router.get('/me', authMiddleware, async (req, res) => {
  res.json({ user: await User.findById(req.userId).select('-password') });
});

// PATCH /api/auth/me
router.patch('/me', authMiddleware, async (req, res) => {
  const { emailReminders } = req.body;
  if (typeof emailReminders !== 'boolean') throw new ApiError(400, 'Nothing to update');
  const user = await User.findByIdAndUpdate(req.userId, { $set: { emailReminders } }, { returnDocument: 'after' }).select(
    '-password',
  );
  res.json({ user });
});

// GET /api/auth/me/export
router.get('/me/export', authMiddleware, async (req, res) => {
  res.json(await exportData(req.userId));
});

// DELETE /api/auth/me
router.delete('/me', authMiddleware, limits.passwordCheck, async (req, res) => {
  await auth.checkPassword(req.account, req.body.password, 'Wrong password');
  await deleteAccount(req.account);
  res.json({ deleted: true });
});

module.exports = router;
