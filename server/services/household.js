const crypto = require('crypto');
const Pantry = require('../models/Pantry');
const ShoppingList = require('../models/ShoppingList');
const MealPlan = require('../models/MealPlan');
const User = require('../models/User');
const Household = require('../models/Household');
const { emailEnabled } = require('../integrations/email');
const { ApiError } = require('../utils/apiError');
const { isEmail } = require('../utils/validate');
const { sendHouseholdInvite } = require('./notifications');
const { moveUserSockets, notifyHousehold } = require('./realtime');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; //no 0/O, 1/I
const CODE_LENGTH = 8;
const MAX_MEMBERS = 6;
const MAX_CODE_TRIES = 5;
const MAX_INVITE_EMAILS = 10; //per household per day
const MAX_NAME = 40;
const FULL = `This household is full (${MAX_MEMBERS} members)`;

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

async function createHousehold(user, name) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed || trimmed.length > MAX_NAME) throw new ApiError(400, `Give the household a name (up to ${MAX_NAME} characters)`);

  const household = await saveWithNewCode(new Household({ name: trimmed, ownerId: user._id, members: [{ userId: user._id }] }));
  await moveData(user._id, household._id);
  await enter(user, household);
  return household;
}

async function joinHousehold(user, input) {
  const code = String(input ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!code) throw new ApiError(400, 'Enter an invite code');

  //the filter leaves out full households, so two people can't both take the last place
  const household = await Household.findOneAndUpdate(
    { inviteCode: code, [`members.${MAX_MEMBERS - 1}`]: { $exists: false } },
    { $push: { members: { userId: user._id } } },
    { returnDocument: 'after' },
  );
  if (!household) {
    if (await Household.exists({ inviteCode: code })) throw new ApiError(400, FULL);
    throw new ApiError(404, 'No household with this code');
  }
  await enter(user, household);
  return household;
}

async function enter(user, household) {
  user.householdId = household._id;
  await user.save();
  moveUserSockets(user._id, null, household._id);
  notifyHousehold(household._id);
}

async function kickMember(household, memberId) {
  if (household.ownerId.equals(memberId)) throw new ApiError(400, 'Use Leave to leave the household');
  if (!household.members.some((m) => m.userId.toString() === memberId)) throw new ApiError(404, 'Member not found');
  await removeMember(household, memberId);
}

async function changeInviteCode(household) {
  await saveWithNewCode(household);
  notifyHousehold(household._id);
}

async function countInvite(household) {
  const today = new Date().toISOString().slice(0, 10);
  await Household.updateOne({ _id: household._id, invitesDay: { $ne: today } }, { $set: { invitesDay: today, invitesSent: 0 } });
  const counted = await Household.updateOne(
    { _id: household._id, invitesSent: { $lt: MAX_INVITE_EMAILS } },
    { $inc: { invitesSent: 1 } },
  );
  if (!counted.modifiedCount) throw new ApiError(429, `At most ${MAX_INVITE_EMAILS} invite emails a day. Send the link instead.`);
}

async function emailInvite(household, from, input) {
  if (!isEmail(input)) throw new ApiError(400, 'Enter a valid email');
  const to = input.trim().toLowerCase();
  if (household.members.length >= MAX_MEMBERS) throw new ApiError(400, FULL);
  if (!emailEnabled()) throw new ApiError(503, 'Emails are not set up on the server. Send the link instead.');
  if (await User.exists({ email: to, householdId: household._id }))
    throw new ApiError(400, 'This person is already in the household');

  await countInvite(household);
  try {
    await sendHouseholdInvite({ to, from, household });
  } catch (err) {
    console.error('Invite email failed:', err.message);
    throw new ApiError(502, 'The email could not be sent. Send the link instead.');
  }
}

module.exports = { view, createHousehold, joinHousehold, removeMember, kickMember, changeInviteCode, emailInvite, deleteData };
