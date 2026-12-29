const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseReceiptText } = require('../../integrations/ocr');
const { resolveEntry } = require('../../services/storeDictionary');

test('reads products, amounts, discounts and the total', () => {
  const receipt = parseReceiptText(
    [
      'Biedronka',
      'PARAGON FISKALNY',
      'MLEKO UHT 3,2% 2 x 3,49 6,98C',
      'SER GOUDA PLAST 7,99C',
      'RABAT -1,00',
      'BANANY 0,850 x 5,99 5,09C',
      'TORBA PAPIEROWA 0,99A',
      'SUMA PLN 20,05',
      'KARTA 20,05',
    ].join('\n'),
  );

  assert.equal(receipt.store, 'Biedronka');
  assert.equal(receipt.total, 20.05);
  assert.deepEqual(
    receipt.lines.map((l) => [l.text, l.quantity, l.unit, l.price, l.isFood]),
    [
      ['MLEKO UHT 3,2%', 2, 'pcs', 6.98, true],
      ['SER GOUDA PLAST', 1, 'pcs', 6.99, true],
      ['BANANY', 0.85, 'kg', 5.09, true],
      ['TORBA PAPIEROWA', 1, 'pcs', 0.99, false],
    ],
  );
});

const by = (userId, name) => ({ userId, name, category: 'Dairy' });
const nameFor = (corrections, ...people) => resolveEntry({ text: 'SER', corrections }, people)?.name;

test('your own correction always counts', () => {
  assert.equal(nameFor([by('me', 'cheese'), by('a', 'milk'), by('b', 'milk')], 'me'), 'cheese');
});

test('a correction from the household counts', () => {
  assert.equal(nameFor([by('partner', 'cheese')], 'me', 'partner'), 'cheese');
});

test('one stranger can not change it for everyone, two who agree can', () => {
  assert.equal(nameFor([by('a', 'soap')], 'me'), undefined);
  assert.equal(nameFor([by('a', 'cheese'), by('b', 'Cheese ')], 'me'), 'cheese');
  assert.equal(nameFor([by('a', 'cheese'), by('a', 'cheese')], 'me'), undefined);
});

test('no answer when strangers disagree', () => {
  assert.equal(nameFor([by('a', 'cheese'), by('b', 'cheese'), by('c', 'soap'), by('d', 'soap')], 'me'), undefined);
});

test('old entries count as a correction of the person who made them', () => {
  const old = { text: 'SER', name: 'cheese', category: 'Dairy', updatedBy: 'a' };
  assert.equal(resolveEntry(old, ['a']).name, 'cheese');
  assert.equal(resolveEntry(old, ['me']), null);
  assert.equal(resolveEntry({ ...old, corrections: [by('b', 'cheese')] }, ['me']).name, 'cheese');
});
