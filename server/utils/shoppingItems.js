const { toBase, convertTo, friendly } = require('./units');
const { isStaple, pantryFor, isExpired } = require('./matching');

const BASE_UNIT = { mass: 'g', volume: 'ml', count: 'pcs' };

const AISLE_CATEGORIES = [
  [/produce|fruit|vegetable/i, 'Fruits & Vegetables'],
  [/milk|egg|dairy|cheese/i, 'Dairy'],
  [/meat|seafood|fish/i, 'Meat & Fish'],
  [/bread|bakery|pasta|rice|cereal|grain/i, 'Bread & Grains'],
  [/spice|seasoning|condiment|oil|vinegar|dressing|sauce/i, 'Sauces & Spices'],
  [/beverage|drink|tea|coffee|juice|wine|beer/i, 'Drinks'],
  [/canned|jarred|baking|nut|dried|snack|frozen|ethnic/i, 'Canned & Dry Goods'],
];

function aisleToCategory(aisle = '') {
  return AISLE_CATEGORIES.find(([pattern]) => pattern.test(aisle))?.[1] ?? 'Other';
}

function mergeIngredients(plan, recipes) {
  const merged = new Map();

  for (const entry of plan.entries) {
    const recipe = recipes.get(entry.recipeId);
    if (!recipe) continue;
    const factor = entry.servings / recipe.servings;

    for (const ingredient of recipe.ingredients) {
      if (isStaple(ingredient.name)) continue;
      const { dim, value } = toBase(ingredient.amount * factor, ingredient.unit);
      if (dim === 'tiny') continue;

      const item = merged.get(ingredient.name) ?? {
        name: ingredient.name,
        aisle: ingredient.aisle || 'Other',
        amounts: {},
        recipes: new Set(),
      };
      const bucket = Object.keys(item.amounts).find((d) => convertTo(d, 1, BASE_UNIT[dim], ingredient.name) !== null) ?? dim;
      const amount = bucket === dim ? value : convertTo(bucket, value, BASE_UNIT[dim], ingredient.name);
      item.amounts[bucket] = (item.amounts[bucket] ?? 0) + amount;
      item.recipes.add(recipe.title);
      merged.set(ingredient.name, item);
    }
  }
  return [...merged.values()];
}

const isExact = (stock, name) => stock.name.toLowerCase().trim() === name.toLowerCase().trim();

//takes the amount out of the stock, so two ingredients can't use the same rice twice. Returns what is still needed
function takeFromStock(stock, dim, needed, name) {
  let left = needed;
  for (const item of stock) {
    const available = convertTo(dim, item.quantity, item.unit, name);
    if (!(available > 0) || left <= 0) continue;
    const taken = Math.min(available, left);
    item.quantity *= 1 - taken / available;
    left -= taken;
  }
  return left;
}

function subtractPantry(items, pantryItems) {
  const stockLeft = pantryItems.filter((p) => !isExpired(p)).map(({ name, quantity, unit }) => ({ name, quantity, unit }));
  const result = [];

  for (const item of items) {
    const stock = pantryFor(item.name, stockLeft).sort((a, b) => isExact(b, item.name) - isExact(a, item.name));

    for (const [dim, needed] of Object.entries(item.amounts)) {
      const toBuy = takeFromStock(stock, dim, needed, item.name);
      if (toBuy <= 0.001) continue;

      const otherUnits = stock.filter((p) => p.quantity > 0 && convertTo(dim, 1, p.unit, item.name) === null);
      result.push({
        name: item.name,
        ...friendly(dim, toBuy),
        aisle: item.aisle,
        category: aisleToCategory(item.aisle),
        recipes: [...item.recipes],
        note: otherUnits.length ? `In pantry: ${otherUnits.map((p) => `${p.quantity} ${p.unit}`).join(', ')}` : '',
      });
    }
  }
  return result;
}

function buildShoppingItems(plan, recipes, pantryItems) {
  return subtractPantry(mergeIngredients(plan, recipes), pantryItems).sort(
    (a, b) => a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name),
  );
}

module.exports = { buildShoppingItems };
