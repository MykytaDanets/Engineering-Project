const MealPlan = require('../models/MealPlan');
const { DIETS, INTOLERANCES } = require('../config/diets');
const { ApiError } = require('../utils/apiError');
const { isText } = require('../utils/validate');
const { rankRecipes, isExpired } = require('../utils/matching');
const { getItems } = require('./pantry');
const { candidateRecipes } = require('./recipeSearch');

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const MAX_PER_DAY = 6;
const MAX_SERVINGS = 20;
const MAX_TITLE = 200;
const MAX_URL = 500;

async function getPlan(ownerId, week) {
  return (
    (await MealPlan.findOne({ userId: ownerId, weekStart: week })) ??
    new MealPlan({ userId: ownerId, weekStart: week, entries: [] })
  );
}

async function findEntry(ownerId, week, entryId) {
  const plan = await getPlan(ownerId, week);
  const entry = plan.entries.id(entryId);
  if (!entry) throw new ApiError(404, 'Meal not found');
  return { plan, entry };
}

const perDay = (plan, day) => plan.entries.filter((e) => e.day === day).length;

function readDay(value) {
  const day = Number(value);
  if (!DAYS.includes(day)) throw new ApiError(400, 'Invalid day');
  return day;
}

function readServings(value) {
  const servings = Number(value);
  if (!Number.isInteger(servings) || servings < 1 || servings > MAX_SERVINGS)
    throw new ApiError(400, `Servings must be 1–${MAX_SERVINGS}`);
  return servings;
}

function assertRoom(plan, day) {
  if (perDay(plan, day) >= MAX_PER_DAY) throw new ApiError(400, `At most ${MAX_PER_DAY} meals per day`);
}

function readRecipe(body) {
  const { title } = body;
  const recipeId = Number(body.recipeId);
  const image = body.image || '';
  if (!Number.isSafeInteger(recipeId) || recipeId <= 0 || !isText(title, MAX_TITLE))
    throw new ApiError(400, 'Recipe id and title are required');
  if (image && !(isText(image, MAX_URL) && image.startsWith('https://'))) throw new ApiError(400, 'Invalid image');
  return { recipeId, title, image, readyInMinutes: Number(body.readyInMinutes) || undefined };
}

async function savePreferences(user, { diet = '', intolerances = [], servings = 2 }) {
  if (!DIETS.includes(diet)) throw new ApiError(400, 'Unknown diet');
  if (!Array.isArray(intolerances) || !intolerances.every((i) => INTOLERANCES.includes(i)))
    throw new ApiError(400, 'Unknown intolerance');
  user.preferences = { diet, intolerances, servings: readServings(servings) };
  await user.save();
  return user.preferences;
}

async function addEntry(ownerId, week, body, defaultServings) {
  const entry = { day: readDay(body.day), servings: readServings(body.servings ?? defaultServings), ...readRecipe(body) };
  const plan = await getPlan(ownerId, week);
  assertRoom(plan, entry.day);
  plan.entries.push(entry);
  return plan.save();
}

async function updateEntry(ownerId, week, entryId, { day, servings }) {
  const { plan, entry } = await findEntry(ownerId, week, entryId);
  if (day != null && readDay(day) !== entry.day) {
    assertRoom(plan, Number(day));
    entry.day = Number(day);
  }
  if (servings != null) entry.servings = readServings(servings);
  return plan.save();
}

async function removeEntry(ownerId, week, entryId) {
  const { plan, entry } = await findEntry(ownerId, week, entryId);
  entry.deleteOne();
  return plan.save();
}

//one recipe for every empty day, the ones that use expiring food first
async function autofill(user, ownerId, week) {
  const items = await getItems(ownerId);
  if (items.every(isExpired)) throw new ApiError(400, 'Add fresh ingredients to your pantry first.');

  const plan = await getPlan(ownerId, week);
  const emptyDays = DAYS.filter((day) => perDay(plan, day) === 0);
  if (!emptyDays.length) throw new ApiError(400, 'Every day already has a meal.');

  const { recipes } = await candidateRecipes(user, items, { ownerId });
  const planned = new Set(plan.entries.map((e) => e.recipeId));
  const ranked = rankRecipes(recipes, items)
    .filter((r) => !planned.has(r.id))
    .sort((a, b) => b.expiring.length - a.expiring.length || b.score - a.score)
    .slice(0, emptyDays.length);

  ranked.forEach(({ id, title, image, readyInMinutes }, i) => {
    plan.entries.push({ day: emptyDays[i], recipeId: id, title, image, readyInMinutes, servings: user.preferences.servings });
  });
  await plan.save();
  return { plan, filled: ranked.length, emptyDays: emptyDays.length };
}

module.exports = { getPlan, savePreferences, addEntry, updateEntry, removeEntry, autofill };
