const express = require('express');
const authMiddleware = require('../middleware/auth');
const {
  loadScope,
  requireHousehold,
  requireNoHousehold,
  requireHouseholdOwner,
  requireConfirmedEmail,
} = require('../middleware/access');
const households = require('../services/household');
const { isPremium } = require('../utils/plan');
const { ApiError } = require('../utils/apiError');

const router = express.Router();
router.use(authMiddleware, loadScope);

// GET /api/household
router.get('/', async (req, res) => {
  res.json(await households.view(req.household, req.user._id));
});

// POST /api/household
router.post('/', requireNoHousehold, async (req, res) => {
  if (!isPremium(req.user)) throw new ApiError(403, 'Households are part of Premium.', { code: 'PREMIUM_REQUIRED' });
  const household = await households.createHousehold(req.user, req.body.name);
  res.status(201).json(await households.view(household, req.user._id));
});

// POST /api/household/join
router.post('/join', requireNoHousehold, async (req, res) => {
  const household = await households.joinHousehold(req.user, req.body.code);
  res.json(await households.view(household, req.user._id));
});

// POST /api/household/leave
router.post('/leave', requireHousehold, async (req, res) => {
  await households.removeMember(req.household, req.user._id);
  res.json({ household: null });
});

// DELETE /api/household/members/:userId
router.delete('/members/:userId', requireHouseholdOwner, async (req, res) => {
  await households.kickMember(req.household, req.params.userId);
  res.json(await households.view(req.household, req.user._id));
});

// POST /api/household/invite
router.post('/invite', requireHouseholdOwner, async (req, res) => {
  await households.changeInviteCode(req.household);
  res.json(await households.view(req.household, req.user._id));
});

// POST /api/household/invite-email
router.post('/invite-email', requireHousehold, requireConfirmedEmail, async (req, res) => {
  await households.emailInvite(req.household, req.user, req.body.email);
  res.json({ sent: true });
});

module.exports = router;
