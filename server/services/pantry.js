const Pantry = require('../models/Pantry');
const { MAX_PANTRY_ITEMS } = require('../config/pantry');
const { ApiError, assertValid } = require('../utils/apiError');
const { retryOnConflict } = require('../utils/retry');
const { validateItem } = require('../utils/pantryItem');

async function getPantry(ownerId) {
  return (
    (await Pantry.findOne({ userId: ownerId })) ??
    Pantry.findOneAndUpdate({ userId: ownerId }, { $setOnInsert: { items: [] } }, { upsert: true, returnDocument: 'after' })
  );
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
  if (pantry.items.length + count > MAX_PANTRY_ITEMS)
    throw new ApiError(400, `A pantry can have at most ${MAX_PANTRY_ITEMS} items`);
}

//loads the pantry, changes it and saves it. Starts again if another household member saved in between
function changePantry(ownerId, change) {
  return retryOnConflict(async () => {
    const pantry = await getPantry(ownerId);
    const result = change(pantry);
    await pantry.save();
    return result;
  });
}

function findItem(pantry, itemId) {
  const item = pantry.items.id(itemId);
  if (!item) throw new ApiError(404, 'Item not found');
  return item;
}

async function addItem(ownerId, body) {
  assertValid(validateItem(body));
  return changePantry(ownerId, (pantry) => {
    assertRoom(pantry, 1);
    pantry.items.push(toItem(body));
    return pantry.items[pantry.items.length - 1];
  });
}

const isSameProduct = (a, b) =>
  a.name.toLowerCase() === b.name.toLowerCase() && a.unit === b.unit && time(a.expiryDate) === time(b.expiryDate);

//the same product with the same unit and expiry date is added up. Returns how many were
function addOrMergeItems(ownerId, bodies) {
  return changePantry(ownerId, (pantry) => {
    assertRoom(pantry, bodies.length);
    let merged = 0;
    for (const item of bodies.map(toItem)) {
      const existing = pantry.items.find((p) => isSameProduct(p, item));
      if (existing) {
        existing.quantity = Math.round((existing.quantity + item.quantity) * 1000) / 1000;
        merged++;
      } else {
        pantry.items.push(item);
      }
    }
    return merged;
  });
}

async function updateItem(ownerId, itemId, body) {
  assertValid(validateItem(body));
  return changePantry(ownerId, (pantry) => {
    const item = findItem(pantry, itemId);
    const changes = toItem(body);
    if (time(changes.expiryDate) !== time(item.expiryDate)) item.reminded = false;
    return item.set(changes);
  });
}

function removeItem(ownerId, itemId) {
  return changePantry(ownerId, (pantry) => {
    findItem(pantry, itemId).deleteOne();
  });
}

async function removeItems(ownerId, ids) {
  if (!Array.isArray(ids) || !ids.length) throw new ApiError(400, 'No items selected');
  const remove = new Set(ids.map(String));
  return changePantry(ownerId, (pantry) => {
    const before = pantry.items.length;
    pantry.items = pantry.items.filter((i) => !remove.has(i._id.toString()));
    return before - pantry.items.length;
  });
}

module.exports = { getPantry, getItems, changePantry, addItem, addOrMergeItems, updateItem, removeItem, removeItems };
