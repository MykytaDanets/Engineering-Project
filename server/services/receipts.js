const StoreDictionary = require('../models/StoreDictionary');
const { readReceiptWithAi } = require('../integrations/gemini');
const { readReceiptWithOcr } = require('../integrations/ocr');
const { resolveEntry, saveCorrections } = require('./storeDictionary');
const { ApiError, assertValid } = require('../utils/apiError');
const { levenshtein } = require('../utils/text');
const { isText } = require('../utils/validate');
const { validateItem, MAX_NAME } = require('../utils/pantryItem');
const { addOrMergeItems } = require('./pantry');
const { consumeUsage, refundUsage } = require('./usage');

const TOTAL_TOLERANCE = 0.02;
const FUZZY_RATIO = 0.4;
const FUZZY_MARGIN = 3;
const MAX_ENTRIES = 5000;
const MAX_ITEMS = 100;
const MAX_STORE = 80;
const MAX_LINE = 200;

const normalizeStore = (s = '') =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9ąćęłńóśźż]+/g, ' ')
    .trim();

const normalizeText = (s = '') =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9ĄĆĘŁŃÓŚŹŻ%]+/g, ' ')
    .trim();

const round = (n) => Math.round(n * 100) / 100;

async function readReceipt(buffer, mimeType, { useAi = true } = {}) {
  if (!useAi) return { ...(await readReceiptWithOcr(buffer)), reader: 'ocr' };
  try {
    const receipt = await readReceiptWithAi(buffer, mimeType);
    if (receipt.lines.length) return { ...receipt, reader: 'ai' };
    console.warn('Gemini found no products, using Tesseract');
  } catch (err) {
    console.warn('Gemini receipt reading failed, using Tesseract:', err.message);
  }
  return { ...(await readReceiptWithOcr(buffer)), reader: 'ocr' };
}

const foldText = (s) => s.replace(/[ĄĆĘŁŃÓŚŹŻ]/g, (c) => 'ACELNOSZZ'['ĄĆĘŁŃÓŚŹŻ'.indexOf(c)]).replace(/\s+/g, '');

function closestEntry(text, entries) {
  const target = foldText(text);
  const ranked = entries
    .map((e) => ({ entry: e, distance: levenshtein(target, foldText(e.text)) }))
    .sort((a, b) => a.distance - b.distance);
  const [best, second] = ranked;
  if (!best) return null;
  const ratio = best.distance / Math.max(target.length, foldText(best.entry.text).length);
  const clearWinner = !second || second.distance - best.distance >= FUZZY_MARGIN;
  return ratio <= FUZZY_RATIO && clearWinner ? best.entry : null;
}

async function applyDictionary(store, lines, people) {
  if (!store) return lines;
  const needsFuzzy = lines.some((l) => l.source === 'ocr');
  const query = needsFuzzy ? { store } : { store, text: { $in: lines.map((l) => normalizeText(l.text)) } };
  const found = await StoreDictionary.find(query).limit(MAX_ENTRIES).lean();
  const entries = found.map((e) => resolveEntry(e, people)).filter(Boolean);
  const known = new Map(entries.map((e) => [e.text, e]));

  return lines.map((line) => {
    const exact = known.get(normalizeText(line.text));
    if (exact) return { ...line, name: exact.name, category: exact.category, source: 'dictionary' };

    const similar = line.source === 'ocr' && closestEntry(normalizeText(line.text), entries);
    return similar ? { ...line, name: similar.name, category: similar.category, source: 'similar' } : line;
  });
}

function lineWarnings(line, total) {
  const warnings = [];
  if (!(line.price > 0)) warnings.push('No price found');
  if (total > 0 && line.price > total) warnings.push('Price is higher than the receipt total');
  if (!line.isFood) warnings.push('Looks like a non-food item');
  if (line.source === 'ocr') warnings.push('Not recognised – check the name and category');
  if (line.source === 'similar') warnings.push('Guessed from a similar line seen before – check it');
  return warnings;
}

async function prepareReceipt(receipt, people) {
  const store = normalizeStore(receipt.store);
  const lines = await applyDictionary(store, receipt.lines, people);

  const linesSum = round(lines.reduce((sum, l) => sum + (Number(l.price) || 0), 0));
  const total = round(receipt.total || 0);
  const difference = round(total - linesSum);

  return {
    store: receipt.store.slice(0, MAX_STORE),
    date: receipt.date,
    reader: receipt.reader,
    total,
    linesSum,
    difference,
    totalMatches: total > 0 && Math.abs(difference) <= TOTAL_TOLERANCE,
    lines: lines.map((line, i) => ({
      id: i,
      text: line.text.slice(0, MAX_LINE),
      name: line.name.slice(0, MAX_NAME),
      quantity: line.quantity > 0 ? line.quantity : 1,
      unit: line.unit,
      category: line.category,
      price: round(Number(line.price) || 0),
      isFood: line.isFood,
      source: line.source,
      warnings: lineWarnings(line, total),
      add: line.isFood,
    })),
  };
}

async function learnCorrections(store, items, userId) {
  const key = normalizeStore(store);
  const corrections = items.filter((i) => i.corrected && normalizeText(i.text));
  if (!key || !corrections.length) return 0;

  await saveCorrections(
    key,
    corrections.map((i) => ({ text: normalizeText(i.text), name: i.name.trim(), category: i.category })),
    userId,
  );
  return corrections.length;
}

//AI while the user has scans left, then plain text reading. A scan the AI did not do is given back
async function scanReceipt(user, household, photo) {
  const useAi = await consumeUsage(user, 'receipts');
  let receipt;
  try {
    receipt = await readReceipt(photo.buffer, photo.mimetype, { useAi });
  } catch (err) {
    if (useAi) await refundUsage(user, 'receipts');
    console.error('Reading a receipt failed:', err.message);
    throw new ApiError(502, 'Could not read the receipt. Try another photo.');
  } finally {
    photo.buffer = null;
  }
  if (useAi && receipt.reader !== 'ai') await refundUsage(user, 'receipts');
  if (!receipt.lines.length)
    throw new ApiError(422, 'No products found on this photo. Try again with the whole receipt in good light.');

  const people = [user._id, ...(household?.members.map((m) => m.userId) ?? [])];
  return { ...(await prepareReceipt(receipt, people)), basic: !useAi };
}

function assertReceipt(store, items) {
  if (!Array.isArray(items) || !items.length) throw new ApiError(400, 'Select at least one item to add.');
  if (items.length > MAX_ITEMS) throw new ApiError(400, `A receipt can have at most ${MAX_ITEMS} items.`);
  if (store && !isText(store, MAX_STORE)) throw new ApiError(400, 'The store name is too long');
  for (const item of items) {
    assertValid(validateItem(item));
    if (item.text && !isText(item.text, MAX_LINE)) throw new ApiError(400, 'A receipt line is too long');
  }
}

async function confirmReceipt(userId, ownerId, { store = '', items }) {
  assertReceipt(store, items);
  const merged = await addOrMergeItems(ownerId, items);
  const learned = await learnCorrections(store, items, userId);
  return { added: items.length - merged, merged, learned };
}

module.exports = { scanReceipt, confirmReceipt };
