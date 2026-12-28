const { getRecipe } = require('../integrations/spoonacular');
const { PARTNERS } = require('../config/promo');
const { ApiError } = require('../utils/apiError');
const { rankRecipes, cookRecipe, isExpired } = require('../utils/matching');
const { getPantry, getItems } = require('./pantry');
const { candidateRecipes } = require('./recipeSearch');
const { pickSponsored, count } = require('./promo');

const MAX_SERVINGS = 50;

async function suggestRecipes(user, ownerId, { fresh }) {
  const items = await getItems(ownerId);
  if (!items.length) return { recipes: [], message: 'Add ingredients to your pantry first.' };
  if (items.every(isExpired)) return { recipes: [], message: 'Everything in your pantry has expired. Add something fresh first.' };

  const { recipes, ...search } = await candidateRecipes(user, items, { ownerId, fresh });
  const sponsored = pickSponsored(user, items);
  if (sponsored) count('sponsored', sponsored.id, 'views');
  return { recipes: rankRecipes(recipes, items), sponsored, ...search };
}

async function recipeInfo(id) {
  const { title, image, readyInMinutes, servings, sourceUrl, summary, ingredients, instructions, sponsor = null, id: recipeId } = await getRecipe(id);
  return {
    id: recipeId, title, image, readyInMinutes, servings, sourceUrl, summary, instructions, sponsor,
    ingredients: ingredients.map((i) => i.original),
    partners: PARTNERS.map((p) => ({ id: p.id, name: p.name })),
  };
}

async function cook(ownerId, id, servings) {
  if (!(servings >= 1 && servings <= MAX_SERVINGS)) throw new ApiError(400, `Servings must be between 1 and ${MAX_SERVINGS}`);
  const pantry = await getPantry(ownerId);
  if (!pantry.items.length) throw new ApiError(400, 'Your pantry is empty.');
  const result = cookRecipe(await getRecipe(id), servings, pantry);
  await pantry.save();
  return result;
}

module.exports = { suggestRecipes, recipeInfo, cook };
