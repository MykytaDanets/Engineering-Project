//who may use a route. All of these come after authMiddleware
const crypto = require('crypto');
const User = require('../models/User');
const Household = require('../models/Household');
const { ApiError } = require('../utils/apiError');
const { isPremium, ownPremium } = require('../utils/plan');

//req.user, req.household and req.dataId: whose pantry, plan and list this is (the user or the household)
async function loadScope(req, _res, next) {
  const user = req.account;
  const household = user.householdId ? await Household.findById(user.householdId) : null;
  if (household && !ownPremium(user)) {
    const members = await User.find({ _id: { $in: household.members.map((m) => m.userId) } }).select(
      'subscriptionStatus graceUntil',
    );
    user.$locals.householdPremium = members.some(ownPremium);
  }

  req.user = user;
  req.household = household;
  req.dataId = household?._id ?? user._id;
  next();
}

function requirePremium(req, _res, next) {
  if (!isPremium(req.user)) throw new ApiError(403, 'This feature is part of Premium.', { code: 'PREMIUM_REQUIRED' });
  next();
}

function requireHousehold(req, _res, next) {
  if (!req.household) throw new ApiError(400, 'You are not in a household');
  next();
}

function requireNoHousehold(req, _res, next) {
  if (req.household) throw new ApiError(400, 'Leave your household first');
  next();
}

function requireHouseholdOwner(req, _res, next) {
  if (!req.household?.ownerId.equals(req.user._id)) throw new ApiError(403, 'Only the owner of the household can do this');
  next();
}

function requireConfirmedEmail(req, _res, next) {
  if (req.user.emailVerified === false) throw new ApiError(403, 'Confirm your own email first, or send the link instead.');
  next();
}

//for the scheduled jobs, used instead of authMiddleware
function requireJobSecret(req, _res, next) {
  if (!process.env.JOB_SECRET) throw new ApiError(503, 'JOB_SECRET is not set');
  const given = Buffer.from(req.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${process.env.JOB_SECRET}`);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) throw new ApiError(401, 'Not authorised');
  next();
}

module.exports = {
  loadScope,
  requirePremium,
  requireHousehold,
  requireNoHousehold,
  requireHouseholdOwner,
  requireConfirmedEmail,
  requireJobSecret,
};
