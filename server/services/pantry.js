const Pantry = require('../models/Pantry');
const { MAX_PANTRY_ITEMS } = require('../config/pantry');
const { ApiError, assertValid } = require('../utils/apiError');
const { validateItem } = require('../utils/pantryItem');

async function getPantry(ownerId) {
  return (await Pantry.findOne({ userId: ownerId }))
    ?? Pantry.findOneAndUpdate({ userId: ownerId }, { $setOnInsert: { items: [] } }, { upsert: true, returnDocument: 'after' });
}

const getItems = async (ownerId) => (await getPantry(ownerId)).items;

const toItem = ({ name, quantity, unit, category, expiryDate }) => ({
  name: name.trim(),
  quantity: Number(quantity),
  unit,
  category,
  expiryDate: expiryDate ? new Date(expiryDate) : null,
});

const time = (date) => date?.getTime() ?? null;

function assertRoom(pantry, count) {
  if (pantry.items.length + count > MAX_PANTRY_ITEMS) throw new ApiError(400, `A pantry can have at most ${MAX_PANTRY_ITEMS} items`);
}

async function addItem(ownerId, body) {
  assertValid(validateItem(body));
  const pantry = await getPantry(ownerId);
  assertRoom(pantry, 1);
  pantry.items.push(toItem(body));
  await pantry.save();
  return pantry.items[pantry.items.length - 1];
}

//the same product with the same unit and expiry date is added up. Returns how many were
async function addOrMergeItems(ownerId, bodies) {
  const pantry = await getPantry(ownerId);
  assertRoom(pantry, bodies.length);
  let merged = 0;
  for (const item of bodies.map(toItem)) {
    const existing = pantry.items.find((p) =>
      p.name.toLowerCase() === item.name.toLowerCase() && p.unit === item.unit && time(p.expiryDate) === time(item.expiryDate)
    );
    if (existing) {
      existing.quantity = Math.round((existing.quantity + item.quantity) * 1000) / 1000;
      merged++;
    } else {
      pantry.items.push(item);
    }
  }
  await pantry.save();
  return merged;
}

async function findItem(ownerId, itemId) {
  const pantry = await getPantry(ownerId);
  const item = pantry.items.id(itemId);
  if (!item) throw new ApiError(404, 'Item not found');
  return { pantry, item };
}

async function updateItem(ownerId, itemId, body) {
  assertValid(validateItem(body));
  const { pantry, item } = await findItem(ownerId, itemId);
  const changes = toItem(body);
  if (time(changes.expiryDate) !== time(item.expiryDate)) item.reminded = false;
  item.set(changes);
  await pantry.save();
  return item;
}

async function removeItem(ownerId, itemId) {
  const { pantry, item } = await findItem(ownerId, itemId);
  item.deleteOne();
  await pantry.save();
}

async function removeItems(ownerId, ids) {
  if (!Array.isArray(ids) || !ids.length) throw new ApiError(400, 'No items selected');
  const pantry = await getPantry(ownerId);
  const remove = new Set(ids.map(String));
  const before = pantry.items.length;
  pantry.items = pantry.items.filter((i) => !remove.has(i._id.toString()));
  await pantry.save();
  return before - pantry.items.length;
}

module.exports = { getPantry, getItems, addItem, addOrMergeItems, updateItem, removeItem, removeItems };
