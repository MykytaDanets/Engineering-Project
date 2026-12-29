const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rankRecipes, cookRecipe, isExpired, expiresSoon } = require('../../utils/matching');
const { item, ingredient, recipe } = require('./helpers');

const match = (ingredients, pantry) => rankRecipes([recipe(1, ingredients)], pantry)[0];

test('match percent follows the quantities', () => {
  const need = [ingredient('milk', 500, 'ml'), ingredient('rice', 200, 'g')];
  assert.equal(match(need, [item('milk', 1, 'L'), item('rice', 1, 'kg')]).matchPercent, 100);
  assert.equal(match(need, [item('milk', 250, 'ml')]).matchPercent, 25);
  assert.equal(match(need, []).matchPercent, 0);
});

test('sorts ingredients into have, not enough and missing', () => {
  const result = match(
    [ingredient('milk', 500, 'ml'), ingredient('rice', 200, 'g'), ingredient('beef', 100, 'g'), ingredient('salt', 1, 'tsp')],
    [item('milk', 1, 'L'), item('rice', 50, 'g')],
  );
  assert.deepEqual([result.have, result.partial, result.missing], [['milk'], ['rice'], ['beef']]);
});

test('expired food does not count, food that expires today does', () => {
  const need = [ingredient('milk', 500, 'ml')];
  assert.equal(match(need, [item('milk', 1, 'L', -1)]).matchPercent, 0);
  assert.equal(match(need, [item('milk', 1, 'L', 0)]).matchPercent, 100);
  assert.equal(isExpired(item('milk', 1, 'L')), false);
});

test('recipes that use expiring food come first', () => {
  const pantry = [item('milk', 1, 'L', 1), item('rice', 1, 'kg')];
  const ranked = rankRecipes([recipe(1, [ingredient('rice', 100, 'g')]), recipe(2, [ingredient('milk', 100, 'ml')])], pantry);
  assert.deepEqual(
    ranked.map((r) => r.id),
    [2, 1],
  );
  assert.deepEqual(ranked[0].expiring, ['milk']);
  assert.equal(expiresSoon(item('milk', 1, 'L', 4)), false);
});

test('cooking scales with servings and uses the oldest food first', () => {
  const pantry = { items: [item('milk', 1, 'L', 9), item('milk', 300, 'ml', 1)] };
  const result = cookRecipe(recipe(1, [ingredient('milk', 250, 'ml')], 1), 2, pantry);
  assert.deepEqual(
    pantry.items.map((i) => [i.quantity, i.unit]),
    [[0.8, 'L']],
  );
  assert.deepEqual(result.removed, ['milk']);
  assert.deepEqual(result.used, [{ name: 'milk', amount: 500, unit: 'ml' }]);
});

test('cooking says what it could not subtract', () => {
  const pantry = { items: [item('milk', 1, 'L', -2), item('pizza', 1, 'pcs'), item('rice', 50, 'g')] };
  const { skipped } = cookRecipe(
    recipe(1, [
      ingredient('milk', 100, 'ml'),
      ingredient('pizza', 100, 'g'),
      ingredient('rice', 100, 'g'),
      ingredient('beef', 100, 'g'),
    ]),
    1,
    pantry,
  );
  assert.deepEqual(
    skipped.map((s) => s.name),
    ['milk', 'pizza', 'rice', 'beef'],
  );
  assert.match(skipped[0].reason, /expired/);
  assert.equal(pantry.items.find((i) => i.name === 'milk').quantity, 1);
});
