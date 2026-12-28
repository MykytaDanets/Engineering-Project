const express = require('express');
const { handleWebhook } = require('../services/billing');

const router = express.Router();

// POST /api/billing/webhook  – the signature check needs the raw body
router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  res.json(await handleWebhook(req.body, req.headers['stripe-signature']));
});

module.exports = router;
