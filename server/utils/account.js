const User = require('../models/User');
const Household = require('../models/Household');
const Pantry = require('../models/Pantry');
const ShoppingList = require('../models/ShoppingList');
const MealPlan = require('../models/MealPlan');
const StoreDictionary = require('../models/StoreDictionary');
const stripe = require('./stripe');
const { deleteData, removeMember } = require('./household');
const { disconnectUser } = require('./realtime');

const HIDDEN = '-_id -__v -userId';

async function groceryData(ownerId) {
  const [pantry, shoppingList, mealPlans] = await Promise.all([
    Pantry.findOne({ userId: ownerId }).select(HIDDEN).lean(),
    ShoppingList.findOne({ userId: ownerId }).select(HIDDEN).lean(),
    MealPlan.find({ userId: ownerId }).select(HIDDEN).sort('weekStart').lean(),
  ]);
  return { pantry, shoppingList, mealPlans };
}

async function exportData(userId) {
  const user = await User.findById(userId).select('-password -__v').lean();
  if (!user) return null;
  const household = user.householdId ? await Household.findById(user.householdId).lean() : null;
  const member = household?.members.find((m) => m.userId.equals(userId));

  return {
    exportedAt: new Date(),
    account: user,
    ...(await groceryData(userId)),
    household: household && {
      name: household.name,
      isOwner: household.ownerId.equals(userId),
      joinedAt: member?.joinedAt,
      members: household.members.length,
      ...(await groceryData(household._id)),
    },
    receiptCorrections: await StoreDictionary.find({ updatedBy: userId }).select('-_id store text name category updatedAt').lean(),
  };
}

//deleting the Stripe customer also cancels the subscription
async function deleteBilling(customerId) {
  if (!customerId) return;
  try {
    await stripe().customers.del(customerId);
  } catch (err) {
    if (err.code !== 'resource_missing') throw err;
  }
}

//billing goes first: if it fails nothing is deleted. Every step can be repeated.
async function deleteAccount(user) {
  await deleteBilling(user.stripeCustomerId);
  const household = user.householdId ? await Household.findById(user.householdId) : null;
  if (household) await removeMember(household, user._id);
  await deleteData(user._id);
  await StoreDictionary.updateMany({ updatedBy: user._id }, { $unset: { updatedBy: 1 } });
  await User.deleteOne({ _id: user._id });
  disconnectUser(user._id);
}

module.exports = { exportData, deleteAccount };
