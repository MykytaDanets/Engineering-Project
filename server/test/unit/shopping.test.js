const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildShoppingItems } = require('../../utils/shoppingItems');
const { item, ingredient, recipe } = require('./helpers');

function shoppingList(recipes, pantry = [], servings = 1) {
  const plan = { entries: recipes.map((r) => ({ recipeId: r.id, servings })) };
  return buildShoppingItems(plan, new Map(recipes.map((r) => [r.id, r])), pantry).map((i) => `${i.name} ${i.quantity} ${i.unit}`);
}

test('adds up the same ingredient from several meals', () => {
  assert.deepEqual(shoppingList([recipe(1, [ingredient('rice', 200, 'g')]), recipe(2, [ingredient('rice', 0.3, 'kg')])]), [
    'rice 500 g',
  ]);
});

test('scales with servings', () => {
  assert.deepEqual(shoppingList([recipe(1, [ingredient('rice', 200, 'g')], 2)], [], 4), ['rice 400 g']);
});

test('subtracts the pantry, also in other units', () => {
  const list = shoppingList(
    [recipe(1, [ingredient('milk', 1, 'L'), ingredient('egg', 100, 'g')])],
    [item('milk', 400, 'ml'), item('eggs', 6, 'pcs')],
  );
  assert.deepEqual(list, ['milk 600 ml']);
});

test('expired food has to be bought again', () => {
  assert.deepEqual(shoppingList([recipe(1, [ingredient('milk', 500, 'ml')])], [item('milk', 1, 'L', -1)]), ['milk 500 ml']);
});

test('the same stock is not used for two ingredients', () => {
  const list = shoppingList(
    [recipe(1, [ingredient('white rice', 400, 'g'), ingredient('brown rice', 400, 'g')])],
    [item('rice', 500, 'g')],
  );
  assert.deepEqual(list, ['brown rice 300 g']);
});

test('salt and water are never on the list', () => {
  assert.deepEqual(shoppingList([recipe(1, [ingredient('salt', 5, 'g'), ingredient('water', 1, 'L')])]), []);
});

test('the pantry itself is not changed', () => {
  const pantry = [item('rice', 500, 'g')];
  shoppingList([recipe(1, [ingredient('rice', 200, 'g')])], pantry);
  assert.equal(pantry[0].quantity, 500);
});
