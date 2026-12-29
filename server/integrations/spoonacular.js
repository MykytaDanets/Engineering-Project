const axios = require('axios');
const cache = require('../utils/cache');
const { ApiError } = require('../utils/apiError');
const { SPONSORED_RECIPES } = require('../config/promo');

const BASE_URL = 'https://api.spoonacular.com';
const SEARCH_RESULTS = 12;
const TIMEOUT_MS = 20000;

function apiKey() {
  const key = process.env.SPOONACULAR_API_KEY;
  if (!key || key === 'your_spoonacular_api_key_here') {
    throw new ApiError(503, 'SPOONACULAR_API_KEY is not configured in .env');
  }
  return key;
}

async function get(path, params) {
  const key = apiKey();
  try {
    const { data } = await axios.get(`${BASE_URL}${path}`, { params: { apiKey: key, ...params }, timeout: TIMEOUT_MS });
    return data;
  } catch (err) {
    if (err.code === 'ECONNABORTED') throw new ApiError(504, 'Recipe search is slow right now. Try again in a minute.');
    const status = err.response?.status;
    if ([401, 402].includes(status)) throw new ApiError(503, 'Invalid or exhausted Spoonacular API key.');
    if (status === 404) throw new ApiError(404, 'Recipe not found');
    console.error('Spoonacular failed:', status ?? err.code ?? err.message);
    throw new ApiError(502, 'Recipes are not available right now. Try again in a minute.');
  }
}

const stripHtml = (s) => s?.replace(/<[^>]*>/g, '') ?? '';

//Spoonacular lists several aisles as "A;B" and unknown ones as "?"
function aisleOf(text) {
  const [first] = (text ?? '').split(';');
  return /[a-z]/i.test(first) ? first : 'Other';
}

function mapRecipe(raw) {
  return {
    id: raw.id,
    title: raw.title,
    image: raw.image,
    servings: raw.servings || 1,
    readyInMinutes: raw.readyInMinutes,
    sourceUrl: raw.sourceUrl,
    summary: stripHtml(raw.summary),
    instructions: stripHtml(raw.instructions),
    ingredients: (raw.extendedIngredients ?? []).map((i) => ({
      name: (i.name || i.originalName || '').toLowerCase(),
      amount: i.measures?.metric?.amount ?? i.amount ?? 0,
      unit: i.measures?.metric?.unitShort ?? i.unit ?? '',
      aisle: aisleOf(i.aisle),
      original: i.original,
    })),
  };
}

async function searchRecipes(ingredientNames, { diet = '', intolerances = [] } = {}, number = SEARCH_RESULTS) {
  const data = await get('/recipes/complexSearch', {
    includeIngredients: ingredientNames.join(','),
    sort: 'max-used-ingredients',
    fillIngredients: true,
    addRecipeInformation: true,
    instructionsRequired: true,
    number,
    diet: diet || undefined,
    intolerances: intolerances.length ? intolerances.join(',') : undefined,
  });
  const recipes = data.results.map(mapRecipe);
  recipes.forEach((r) => cache.set(`recipe:${r.id}`, r));
  return recipes;
}

const knownRecipe = (id) => SPONSORED_RECIPES.find((r) => r.id === id) ?? cache.get(`recipe:${id}`);

async function getRecipes(ids) {
  const unique = [...new Set(ids.map(Number))];
  const found = new Map(unique.map((id) => [id, knownRecipe(id)]).filter(([, r]) => r));
  const missing = unique.filter((id) => !found.has(id));

  if (missing.length) {
    const data = await get('/recipes/informationBulk', { ids: missing.join(','), includeNutrition: false });
    data.map(mapRecipe).forEach((r) => {
      cache.set(`recipe:${r.id}`, r);
      found.set(r.id, r);
    });
  }
  return found;
}

async function getRecipe(id) {
  const recipe = (await getRecipes([id])).get(Number(id));
  if (!recipe) throw new ApiError(404, 'Recipe not found');
  return recipe;
}

module.exports = { searchRecipes, getRecipes, getRecipe };
