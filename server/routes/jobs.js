const crypto = require('crypto');
const express = require('express');
const PromoStat = require('../models/PromoStat');
const { sendExpiryReminders } = require('../utils/expiryReminders');

const router = express.Router();

let running = false;

function authorised(req) {
  const given = Buffer.from(req.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${process.env.JOB_SECRET}`);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

router.use((req, res, next) => {
  if (!process.env.JOB_SECRET) return res.status(503).json({ message: 'JOB_SECRET is not set' });
  if (!authorised(req)) return res.status(401).json({ message: 'Not authorised' });
  next();
});

// POST /api/jobs/expiry-reminders
router.post('/expiry-reminders', async (req, res) => {
  if (running) return res.status(409).json({ message: 'Already running' });

  running = true;
  try {
    res.json(await sendExpiryReminders());
  } catch (err) {
    res.status(500).json({ message: err.message });
  } finally {
    running = false;
  }
});

// GET /api/jobs/promo-stats  – views and clicks per sponsored recipe and partner
router.get('/promo-stats', async (_req, res) => {
  try {
    const stats = await PromoStat.aggregate([
      { $group: { _id: { kind: '$kind', id: '$targetId' }, views: { $sum: '$views' }, clicks: { $sum: '$clicks' } } },
      { $project: { _id: 0, kind: '$_id.kind', id: '$_id.id', views: 1, clicks: 1 } },
      { $sort: { kind: 1, clicks: -1 } },
    ]);
    res.json({ stats });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
