const crypto = require('crypto');
const Pantry = require('../models/Pantry');
const ShoppingList = require('../models/ShoppingList');
const MealPlan = require('../models/MealPlan');
const User = require('../models/User');
const { moveUserSockets, notifyHousehold } = require('./realtime');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';//no 0/O, 1/I
const CODE_LENGTH = 8;

function newInviteCode() {
  return Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
}

async function moveData(fromId, toId) {
  await Promise.all([
    Pantry.updateOne({ userId: fromId }, { $set: { userId: toId } }),
    ShoppingList.updateOne({ userId: fromId }, { $set: { userId: toId } }),
    MealPlan.updateMany({ userId: fromId }, { $set: { userId: toId } }),
  ]);
}

async function deleteData(ownerId) {
  await Promise.all([
    Pantry.deleteOne({ userId: ownerId }),
    ShoppingList.deleteOne({ userId: ownerId }),
    MealPlan.deleteMany({ userId: ownerId }),
  ]);
}

async function removeMember(household, userId) {
  const remaining = household.members.filter((m) => !m.userId.equals(userId));
  await User.updateOne({ _id: userId }, { $set: { householdId: null } });
  moveUserSockets(userId, household._id, null);

  if (!remaining.length) {
    await deleteData(userId);
    await moveData(household._id, userId);
    await household.deleteOne();
    notifyHousehold(null, [userId]);
    return;
  }

  household.members = remaining;
  if (household.ownerId.equals(userId)) household.ownerId = remaining[0].userId;
  await household.save();
  notifyHousehold(household._id, [userId]);
}

module.exports = { newInviteCode, moveData, deleteData, removeMember };
