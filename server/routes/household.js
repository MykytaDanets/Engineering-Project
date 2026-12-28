const express = require('express');
const Household = require('../models/Household');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { loadScope } = require('../middleware/plan');
const { isPremium } = require('../utils/plan');
const { newInviteCode, moveData, removeMember } = require('../utils/household');
const { moveUserSockets, notifyHousehold } = require('../utils/realtime');
const { emailEnabled } = require('../utils/email');
const { sendHouseholdInvite } = require('../utils/notifications');

const router = express.Router();
router.use(authMiddleware, loadScope);

const MAX_MEMBERS = 6;
const MAX_CODE_TRIES = 5;
const MAX_INVITE_EMAILS = 10;//per household per day

async function view(household, userId) {
  if (!household) return { household: null };
  const users = await User.find({ _id: { $in: household.members.map((m) => m.userId) } }).select('name email');
  const byId = new Map(users.map((u) => [u._id.toString(), u]));
  return {
    household: {
      id: household._id,
      name: household.name,
      inviteCode: household.inviteCode,
      isOwner: household.ownerId.equals(userId),
      maxMembers: MAX_MEMBERS,
      members: household.members.map((m) => {
        const user = byId.get(m.userId.toString());
        return {
          id: m.userId,
          name: user?.name ?? 'Deleted user',
          email: user?.email ?? '',
          isOwner: household.ownerId.equals(m.userId),
          isYou: m.userId.equals(userId),
          joinedAt: m.joinedAt,
        };
      }),
    },
  };
}

async function saveWithNewCode(household) {
  for (let i = 0; i < MAX_CODE_TRIES; i++) {
    household.inviteCode = newInviteCode();
    try {
      return await household.save();
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  throw new Error('Could not create an invite code, try again');
}

// GET /api/household
router.get('/', async (req, res) => {
  try {
    res.json(await view(req.household, req.user._id));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/household
router.post('/', async (req, res) => {
  const name = String(req.body.name ?? '').trim();
  if (!name || name.length > 40) return res.status(400).json({ message: 'Give the household a name (up to 40 characters)' });
  if (req.household) return res.status(400).json({ message: 'Leave your household first' });
  if (!isPremium(req.user)) {
    return res.status(403).json({ message: 'Households are part of Premium.', code: 'PREMIUM_REQUIRED' });
  }

  try {
    const household = await saveWithNewCode(new Household({
      name,
      ownerId: req.user._id,
      members: [{ userId: req.user._id }],
    }));
    await moveData(req.user._id, household._id);
    req.user.householdId = household._id;
    await req.user.save();
    moveUserSockets(req.user._id, null, household._id);
    notifyHousehold(household._id);
    res.status(201).json(await view(household, req.user._id));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/household/join
router.post('/join', async (req, res) => {
  const code = String(req.body.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) return res.status(400).json({ message: 'Enter an invite code' });
  if (req.household) return res.status(400).json({ message: 'Leave your household first' });

  try {
    const household = await Household.findOneAndUpdate(
      { inviteCode: code, [`members.${MAX_MEMBERS - 1}`]: { $exists: false } },
      { $push: { members: { userId: req.user._id } } },
      { returnDocument: 'after' }
    );
    if (!household) {
      const exists = await Household.exists({ inviteCode: code });
      return res.status(exists ? 400 : 404).json({
        message: exists ? `This household is full (${MAX_MEMBERS} members)` : 'No household with this code',
      });
    }

    req.user.householdId = household._id;
    await req.user.save();
    moveUserSockets(req.user._id, null, household._id);
    notifyHousehold(household._id);
    res.json(await view(household, req.user._id));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/household/leave
router.post('/leave', async (req, res) => {
  if (!req.household) return res.status(400).json({ message: 'You are not in a household' });
  try {
    await removeMember(req.household, req.user._id);
    res.json({ household: null });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/household/members/:userId
router.delete('/members/:userId', async (req, res) => {
  const { household } = req;
  if (!household?.ownerId.equals(req.user._id)) return res.status(403).json({ message: 'Only the owner can remove members' });
  if (req.params.userId === req.user._id.toString()) return res.status(400).json({ message: 'Use Leave to leave the household' });
  if (!household.members.some((m) => m.userId.toString() === req.params.userId)) {
    return res.status(404).json({ message: 'Member not found' });
  }

  try {
    await removeMember(household, req.params.userId);
    res.json(await view(household, req.user._id));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/household/invite
router.post('/invite', async (req, res) => {
  const { household } = req;
  if (!household?.ownerId.equals(req.user._id)) return res.status(403).json({ message: 'Only the owner can change the invite code' });
  try {
    await saveWithNewCode(household);
    notifyHousehold(household._id);
    res.json(await view(household, req.user._id));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/household/invite-email
router.post('/invite-email', async (req, res) => {
  const { household } = req;
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!household) return res.status(400).json({ message: 'You are not in a household' });
  if (req.user.emailVerified === false) return res.status(403).json({ message: 'Confirm your own email first, or send the link instead.' });
  if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email) || email.length > 254) return res.status(400).json({ message: 'Enter a valid email' });
  if (household.members.length >= MAX_MEMBERS) return res.status(400).json({ message: `This household is full (${MAX_MEMBERS} members)` });
  if (!emailEnabled()) return res.status(503).json({ message: 'Emails are not set up on the server. Send the link instead.' });

  try {
    if (await User.exists({ email, householdId: household._id })) {
      return res.status(400).json({ message: 'This person is already in the household' });
    }

    const today = new Date().toISOString().slice(0, 10);
    await Household.updateOne({ _id: household._id, invitesDay: { $ne: today } }, { $set: { invitesDay: today, invitesSent: 0 } });
    const counted = await Household.updateOne(
      { _id: household._id, invitesSent: { $lt: MAX_INVITE_EMAILS } },
      { $inc: { invitesSent: 1 } }
    );
    if (!counted.modifiedCount) {
      return res.status(429).json({ message: `At most ${MAX_INVITE_EMAILS} invite emails a day. Send the link instead.` });
    }
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }

  try {
    await sendHouseholdInvite({ to: email, from: req.user, household });
    res.json({ sent: true });
  } catch (err) {
    console.error('Invite email failed:', err.message);
    res.status(502).json({ message: 'The email could not be sent. Send the link instead.' });
  }
});

module.exports = router;
