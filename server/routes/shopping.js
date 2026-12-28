const express = require('express');
const authMiddleware = require('../middleware/auth');
const { loadScope, requirePremium } = require('../middleware/access');
const shopping = require('../services/shopping');
const { notifyChange } = require('../services/realtime');
const { ApiError } = require('../utils/apiError');
const { weekStart } = require('../utils/week');

const router = express.Router();
router.use(authMiddleware, loadScope, requirePremium);

// GET /api/shopping
router.get('/', async (req, res) => {
  res.json(await shopping.getList(req.dataId));
});

// POST /api/shopping/generate
router.post('/generate', async (req, res) => {
  const week = weekStart(req.body.week);
  if (!week) throw new ApiError(400, 'Invalid week');
  const list = await shopping.generateList(req.dataId, week);
  notifyChange(req, 'shopping');
  res.json(list);
});

// POST /api/shopping/sync
router.post('/sync', async (req, res) => {
  const { ops } = req.body;
  const { list, toPantry } = await shopping.syncList(req.dataId, ops);
  if (ops.length) notifyChange(req, 'shopping', ...(toPantry ? ['pantry'] : []));
  res.json(list);
});

module.exports = router;
