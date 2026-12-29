const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sameIngredient } = require('../../utils/ingredients');

const SAME = [
  ['milk', 'Milk'],
  ['skim milk', 'milk'],
  ['tomatoes', 'tomato'],
  ['canned tomatoes', 'tomatoes'],
  ['chicken', 'chicken breast'],
  ['garlic cloves', 'garlic'],
  ['egg yolks', 'eggs'],
  ['red onion', 'white onion'],
  ['extra virgin olive oil', 'olive oil'],
  ['white rice', 'rice'],
  ['parmesan cheese', 'cheese'],
  ['brocoli', 'broccoli'],
];

const DIFFERENT = [
  ['peanut butter', 'butter'],
  ['coconut milk', 'milk'],
  ['ice cream', 'cream'],
  ['soy sauce', 'tomato sauce'],
  ['tomato sauce', 'tomato'],
  ['chicken broth', 'beef broth'],
  ['chicken breast', 'duck breast'],
  ['chicken thighs', 'chicken breast'],
  ['sesame oil', 'olive oil'],
  ['red wine', 'white wine'],
  ['sweet potato', 'potato'],
  ['garlic powder', 'garlic'],
];

for (const [a, b] of SAME) {
  test(`${a} is ${b}`, () => {
    assert.equal(sameIngredient(a, b), true);
    assert.equal(sameIngredient(b, a), true);
  });
}

for (const [a, b] of DIFFERENT) {
  test(`${a} is not ${b}`, () => {
    assert.equal(sameIngredient(a, b), false);
    assert.equal(sameIngredient(b, a), false);
  });
}
