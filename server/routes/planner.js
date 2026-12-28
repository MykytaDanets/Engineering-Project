const express = require('express');
const authMiddleware = require('../middleware/auth');
const { loadScope, requirePremium } = require('../middleware/access');
const { DIETS, INTOLERANCES } = require('../config/diets');
const planner = require('../services/planner');
const { notifyChange } = require('../services/realtime');
const { ApiError } = require('../utils/apiError');
const { weekStart } = require('../utils/week');

const router = express.Router();
router.use(authMiddleware, loadScope, requirePremium);

// GET /api/planner/preferences
router.get('/preferences', (req, res) => {
  res.json({ preferences: req.user.preferences, diets: DIETS, intolerances: INTOLERANCES });
});

// PUT /api/planner/preferences
router.put('/preferences', async (req, res) => {
  res.json({ preferences: await planner.savePreferences(req.user, req.body) });
});

//everything below is about one week
router.use((req, _res, next) => {
  req.week = weekStart(req.query.week ?? req.body.week);
  if (!req.week) throw new ApiError(400, 'Invalid week');
  next();
});

// GET /api/planner
router.get('/', async (req, res) => {
  res.json(await planner.getPlan(req.dataId, req.week));
});

// POST /api/planner/entries
router.post('/entries', async (req, res) => {
  const plan = await planner.addEntry(req.dataId, req.week, req.body, req.user.preferences.servings);
  notifyChange(req, 'planner');
  res.status(201).json(plan);
});

// PATCH /api/planner/entries/:entryId
router.patch('/entries/:entryId', async (req, res) => {
  const plan = await planner.updateEntry(req.dataId, req.week, req.params.entryId, req.body);
  notifyChange(req, 'planner');
  res.json(plan);
});

// DELETE /api/planner/entries/:entryId
router.delete('/entries/:entryId', async (req, res) => {
  const plan = await planner.removeEntry(req.dataId, req.week, req.params.entryId);
  notifyChange(req, 'planner');
  res.json(plan);
});

// POST /api/planner/autofill
router.post('/autofill', async (req, res) => {
  const result = await planner.autofill(req.user, req.dataId, req.week);
  notifyChange(req, 'planner');
  res.json(result);
});

module.exports = router;
