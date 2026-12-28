const User = require('../models/User');
const { FREE_LIMITS } = require('../config/plans');
const { isPremium, USAGE } = require('../utils/plan');

//false when the free limit is used up. Counts in one step, so two requests at once can't both take the last one
async function consumeUsage(user, kind) {
  if (isPremium(user)) return true;

  const { period, periodKey, countKey } = USAGE[kind];
  const periodField = `usage.${periodKey}`;
  const countField = `usage.${countKey}`;

  const current = period();
  await User.updateOne(
    { _id: user._id, [periodField]: { $ne: current } },
    { $set: { [periodField]: current, [countField]: 0 } }
  );

  const updated = await User.findOneAndUpdate(
    { _id: user._id, [countField]: { $lt: FREE_LIMITS[kind] } },
    { $inc: { [countField]: 1 } },
    { returnDocument: 'after' }
  );
  return Boolean(updated);
}

async function refundUsage(user, kind) {
  if (isPremium(user)) return;
  const { period, periodKey, countKey } = USAGE[kind];
  await User.updateOne(
    { _id: user._id, [`usage.${periodKey}`]: period(), [`usage.${countKey}`]: { $gt: 0 } },
    { $inc: { [`usage.${countKey}`]: -1 } }
  );
}

module.exports = { consumeUsage, refundUsage };
