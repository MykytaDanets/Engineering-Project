const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateItem } = require('../../utils/pantryItem');
const { isEmail } = require('../../utils/validate');
const { passwordError, isCurrentToken } = require('../../utils/session');
const { weekStart } = require('../../utils/week');

const milk = { name: 'Milk', quantity: 1, unit: 'L', category: 'Dairy', expiryDate: '2027-01-05' };

test('accepts a correct pantry item', () => {
  assert.equal(validateItem(milk), null);
  assert.equal(validateItem({ ...milk, quantity: '0.5', expiryDate: '' }), null);
});

test('refuses wrong pantry items', () => {
  const wrong = [
    { name: ' ' },
    { name: 'x'.repeat(101) },
    { quantity: -1 },
    { quantity: 'abc' },
    { quantity: null },
    { unit: 'banana' },
    { category: 'Toys' },
    { expiryDate: 'tomorrow' },
    { expiryDate: '99999-01-01' },
  ];
  wrong.forEach((change) => assert.notEqual(validateItem({ ...milk, ...change }), null, JSON.stringify(change)));
  assert.notEqual(validateItem(null), null);
});

test('refuses emails that are not text', () => {
  assert.equal(isEmail('a@example.com'), true);
  [{ $gt: '' }, ['a@example.com'], 'a@b', 'a b@example.com', 'a@example.com,b@example.com'].forEach((v) =>
    assert.equal(isEmail(v), false),
  );
});

test('checks the password length in characters and bytes', () => {
  assert.equal(passwordError('secret1'), null);
  assert.match(passwordError('12345'), /at least/);
  assert.match(passwordError('ż'.repeat(40)), /too long/);
});

test('a new password makes older sessions invalid', () => {
  assert.equal(isCurrentToken({ tokenVersion: 1 }, { version: 1 }), true);
  assert.equal(isCurrentToken({ tokenVersion: 1 }, { version: 0 }), false);
  assert.equal(isCurrentToken({}, {}), true);
  assert.equal(isCurrentToken(null, { version: 0 }), false);
});

test('a week starts on Monday', () => {
  assert.equal(weekStart('2026-12-27'), '2026-12-21');
  assert.equal(weekStart('2026-12-28'), '2026-12-28');
  assert.equal(weekStart('28.12.2026'), null);
});
