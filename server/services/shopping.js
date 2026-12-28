const ShoppingList = require('../models/ShoppingList');
const MealPlan = require('../models/MealPlan');
const { UNITS } = require('../config/pantry');
const { getRecipes } = require('../integrations/spoonacular');
const { ApiError } = require('../utils/apiError');
const { buildShoppingItems } = require('../utils/shoppingItems');
const { isObject } = require('../utils/validate');
const { validateItem, capitalize, MAX_NAME, MAX_QUANTITY } = require('../utils/pantryItem');
const { getPantry, getItems } = require('./pantry');

const MAX_ITEMS = 300;
const MAX_OPS = 500;
const MAX_TRIES = 5;//another member saved at the same time
const MANUAL_AISLE = 'Added by you';
const OBJECT_ID = /^[a-f\d]{24}$/i;

async function getList(ownerId) {
  return (await ShoppingList.findOne({ userId: ownerId })) ?? new ShoppingList({ userId: ownerId, items: [] });
}

function newItem(body) {
  const name = String(body.name ?? '').trim().slice(0, MAX_NAME);
  const quantity = Number(body.quantity ?? 1);
  const unit = body.unit ?? 'pcs';
  if (!name) return { error: 'Name is required' };
  if (!(quantity > 0 && quantity <= MAX_QUANTITY)) return { error: 'Enter a valid quantity' };
  if (!UNITS.includes(unit)) return { error: 'Invalid unit' };
  return { item: { name, quantity, unit, aisle: MANUAL_AISLE, manual: true } };
}

const findItem = (list, id) => (OBJECT_ID.test(id) ? list.items.id(id) : null);

function moveToPantry(list, pantry, items) {
  let moved = 0;
  for (const item of items) {
    const id = String(item.id);
    if (!item.add || validateItem(item) || pantry.items.some((p) => p.fromListItem === id)) continue;
    pantry.items.push({
      name: capitalize(item.name.trim()),
      quantity: Number(item.quantity),
      unit: item.unit,
      category: item.category,
      expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
      fromListItem: id,
    });
    moved++;
  }
  const done = new Set(items.map((i) => String(i.id)));
  list.items = list.items.filter((i) => !done.has(i._id.toString()));
  return moved;
}

function applyOp(list, op, pantry) {
  switch (op?.type) {
    case 'add': {
      const id = op.item?._id;
      if (!OBJECT_ID.test(id) || list.items.id(id) || list.items.length >= MAX_ITEMS) return;
      const { item } = newItem(op.item);
      if (item) list.items.push({ ...item, _id: id });
      return;
    }
    case 'check': {
      const item = findItem(list, op.id);
      if (item) item.checked = Boolean(op.checked);
      return;
    }
    case 'remove':
      findItem(list, op.id)?.deleteOne();
      return;
    case 'clearChecked':
      list.items = list.items.filter((i) => !i.checked);
      return;
    case 'toPantry':
      if (Array.isArray(op.items)) moveToPantry(list, pantry, op.items.filter(isObject).slice(0, MAX_ITEMS));
  }
}

async function retryOnConflict(work) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (err) {
      const conflict = err.name === 'VersionError' || err.code === 11000;
      if (!conflict || attempt >= MAX_TRIES) throw err;
      await new Promise((resolve) => setTimeout(resolve, attempt * (20 + Math.random() * 80)));
    }
  }
}

//new list from the week's plan, items added by hand stay
async function generateList(ownerId, week) {
  const plan = await MealPlan.findOne({ userId: ownerId, weekStart: week });
  if (!plan?.entries.length) throw new ApiError(400, 'Plan some meals for this week first.');

  const [recipes, pantryItems] = await Promise.all([getRecipes(plan.entries.map((e) => e.recipeId)), getItems(ownerId)]);
  const generated = buildShoppingItems(plan, recipes, pantryItems);

  return retryOnConflict(async () => {
    const list = await getList(ownerId);
    list.items = [...generated, ...list.items.filter((i) => i.manual)];
    list.weekStart = week;
    list.generatedAt = new Date();
    return list.save();
  });
}

//every change is safe to apply twice, a device that got no answer sends it again
async function syncList(ownerId, ops) {
  if (!Array.isArray(ops) || ops.length > MAX_OPS) throw new ApiError(400, 'Invalid changes');
  const toPantry = ops.some((op) => op?.type === 'toPantry');

  const list = await retryOnConflict(async () => {
    const list = await getList(ownerId);
    const pantry = toPantry ? await getPantry(ownerId) : null;
    ops.forEach((op) => applyOp(list, op, pantry));
    await list.save();
    await pantry?.save();
    return list;
  });
  return { list, toPantry };
}

module.exports = { getList, generateList, syncList };
