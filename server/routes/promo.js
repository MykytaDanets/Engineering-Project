const express = require('express');
const limits = require('../middleware/limits');
const { targetUrl, count } = require('../services/promo');
const { ApiError } = require('../utils/apiError');

const router = express.Router();

const MAX_QUERY = 80;

// GET /api/promo/go/:kind/:id  – counts the click and redirects, only to links from config/promo.js
router.get('/go/:kind/:id', limits.promoClick, (req, res) => {
  const { kind, id } = req.params;
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, MAX_QUERY) : '';
  const url = targetUrl(kind, id, query);
  if (!url) throw new ApiError(404, 'Link not found');

  count(kind, id, 'clicks');
  res.set('Cache-Control', 'no-store').redirect(302, url);
});

module.exports = router;
