const StoreDictionary = require('../models/StoreDictionary');

const MIN_AGREEING = 2; //different people before a correction is used for everyone

const same = (a, b) => String(a) === String(b);

function correctionsOf(entry) {
  const corrections = entry.corrections ?? [];
  const old = entry.updatedBy && !corrections.some((c) => same(c.userId, entry.updatedBy));
  return old ? [...corrections, { userId: entry.updatedBy, name: entry.name, category: entry.category }] : corrections;
}

function agreedCorrection(corrections) {
  const groups = new Map();
  for (const c of corrections) {
    const key = `${c.name.toLowerCase().trim()}|${c.category}`;
    const group = groups.get(key) ?? { name: c.name, category: c.category, users: new Set() };
    group.users.add(String(c.userId));
    groups.set(key, group);
  }
  const [best, second] = [...groups.values()].sort((a, b) => b.users.size - a.users.size);
  if (!best || best.users.size < MIN_AGREEING || best.users.size === second?.users.size) return null;
  return best;
}

//people: the user first, then the rest of the household
function resolveEntry(entry, people) {
  const corrections = correctionsOf(entry);
  const own = people.map((id) => corrections.find((c) => same(c.userId, id))).find(Boolean);
  const found = own ?? agreedCorrection(corrections);
  return found ? { text: entry.text, name: found.name, category: found.category } : null;
}

async function saveCorrections(store, corrections, userId) {
  await StoreDictionary.bulkWrite(
    corrections.flatMap(({ text, name, category }) => [
      { updateOne: { filter: { store, text }, update: { $pull: { corrections: { userId } } } } },
      { updateOne: { filter: { store, text }, update: { $push: { corrections: { userId, name, category } } }, upsert: true } },
    ]),
  );
}

const madeBy = (userId) => ({ $or: [{ 'corrections.userId': userId }, { updatedBy: userId }] });

async function exportCorrections(userId) {
  const entries = await StoreDictionary.find(madeBy(userId)).lean();
  return entries.map((entry) => {
    const { name, category } = correctionsOf(entry).find((c) => same(c.userId, userId));
    return { store: entry.store, text: entry.text, name, category };
  });
}

async function deleteCorrections(userId) {
  await StoreDictionary.updateMany({ 'corrections.userId': userId }, { $pull: { corrections: { userId } } });
  await StoreDictionary.updateMany({ updatedBy: userId }, { $unset: { updatedBy: 1, name: 1, category: 1 } });
  await StoreDictionary.deleteMany({ updatedBy: { $exists: false }, 'corrections.0': { $exists: false } });
}

module.exports = { resolveEntry, saveCorrections, exportCorrections, deleteCorrections };
