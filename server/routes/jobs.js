const express = require('express');
const { requireJobSecret } = require('../middleware/access');
const { sendExpiryReminders } = require('../services/reminders');
const { promoStats } = require('../services/promo');
const { ApiError } = require('../utils/apiError');

const router = express.Router();
router.use(requireJobSecret);

let running = false;

// POST /api/jobs/expiry-reminders
router.post('/expiry-reminders', async (_req, res) => {
  if (running) throw new ApiError(409, 'Already running');
  running = true;
  try {
    res.json(await sendExpiryReminders());
  } finally {
    running = false;
  }
});

// GET /api/jobs/promo-stats
router.get('/promo-stats', async (_req, res) => {
  res.json({ stats: await promoStats() });
});

module.exports = router;
