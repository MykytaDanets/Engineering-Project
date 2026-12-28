const { test } = require('node:test');
const assert = require('node:assert/strict');
const { toBase, convertTo, friendly } = require('../../utils/units');

test('converts to base units', () => {
  assert.deepEqual(toBase(2, 'kg'), { dim: 'mass', value: 2000 });
  assert.deepEqual(toBase(1.5, 'L'), { dim: 'volume', value: 1500 });
  assert.deepEqual(toBase(3, 'Tbsps'), { dim: 'volume', value: 3 * 14.79 });
  assert.deepEqual(toBase(4, ''), { dim: 'count', value: 4 });
});

test('a pinch is too small to measure', () => {
  assert.equal(toBase(1, 'pinch').dim, 'tiny');
});

test('converts between volume and mass by density', () => {
  assert.equal(Math.round(convertTo('mass', 1, 'cup', 'flour')), 127);
  assert.equal(Math.round(convertTo('volume', 1030, 'g', 'milk')), 1000);
});

test('converts pieces to mass when the weight is known', () => {
  assert.equal(convertTo('mass', 2, 'pcs', 'eggs'), 100);
  assert.equal(convertTo('mass', 2, 'pcs', 'pizza'), null);
});

test('rounds amounts to something you can buy', () => {
  assert.deepEqual(friendly('mass', 1500), { quantity: 1.5, unit: 'kg' });
  assert.deepEqual(friendly('mass', 120.2), { quantity: 121, unit: 'g' });
  assert.deepEqual(friendly('volume', 10), { quantity: 2.5, unit: 'tsp' });
  assert.deepEqual(friendly('count', 1.2), { quantity: 2, unit: 'pcs' });
});
