const express = require('express');
const authMiddleware = require('../middleware/auth');
const { loadScope } = require('../middleware/access');
const billing = require('../services/billing');
const { planSummary } = require('../utils/plan');

const router = express.Router();
router.use(authMiddleware);

// GET /api/billing/status
router.get('/status', loadScope, (req, res) => {
  res.json(planSummary(req.user));
});

// POST /api/billing/checkout
router.post('/checkout', async (req, res) => {
  res.json({ url: await billing.startCheckout(req.account) });
});

// POST /api/billing/portal
router.post('/portal', async (req, res) => {
  res.json({ url: await billing.openPortal(req.account, req.body.flow) });
});

module.exports = router;
