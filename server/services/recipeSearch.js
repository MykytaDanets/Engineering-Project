const cache = require('../utils/cache');
const { FREE_LIMITS } = require('../config/plans');
const { ApiError } = require('../utils/apiError');
const { searchRecipes } = require('../integrations/spoonacular');
const { expiresSoon, isExpired } = require('../utils/matching');
const { consumeUsage, refundUsage } = require('./usage');

const EXPIRING_RESULTS = 8;
const EXPIRING_WAIT_MS = 3000; //after that finishes in the background and lands in the cache

const limitReached = () =>
  new ApiError(
    429,
    `You have used all ${FREE_LIMITS.searches} free searches – they reset tomorrow. Upgrade to Premium for unlimited searches.`,
    { code: 'LIMIT_REACHED', kind: 'searches', limit: FREE_LIMITS.searches },
  );

const merge = (focused, main) => [...new Map([...focused, ...main].map((r) => [r.id, r])).values()];

const uniqueNames = (items) => [...new Set(items.map((i) => i.name.toLowerCase().trim()))].sort();

function searchKey(names, expiring, prefs) {
  const intolerances = [...(prefs.intolerances ?? [])].sort().join(',');
  return `search:${names.join(',')}|exp:${expiring.join(',')}|${prefs.diet ?? ''}|${intolerances}`;
}

//fresh: false = after a pantry change reuse the last search instead of paying for a new one
async function candidateRecipes(user, pantryItems, { ownerId = user._id, fresh = true } = {}) {
  const names = uniqueNames(pantryItems.filter((i) => !isExpired(i)));
  const expiring = uniqueNames(pantryItems.filter((i) => expiresSoon(i)));
  const prefs = user.preferences ?? {};
  const key = searchKey(names, expiring, prefs);

  const lastKey = `last:${ownerId}|${searchKey([], [], prefs)}`;

  const cached = cache.get(key);
  if (cached) {
    cache.set(lastKey, key);
    return { recipes: cached, fromCache: true };
  }
  const last = fresh ? null : cache.get(cache.get(lastKey));
  if (last) return { recipes: last, fromCache: true, outdated: true };

  if (!(await consumeUsage(user, 'searches'))) throw limitReached();

  const focusedSearch = expiring.length ? searchRecipes(expiring, prefs, EXPIRING_RESULTS) : Promise.resolve([]);
  focusedSearch.catch(() => {});

  let main;
  try {
    main = await searchRecipes(names, prefs);
  } catch (err) {
    await refundUsage(user, 'searches');
    throw err;
  }

  const timeout = new Promise((resolve) => setTimeout(resolve, EXPIRING_WAIT_MS, null));
  const focused = await Promise.race([focusedSearch.catch(() => []), timeout]);
  if (focused) {
    const recipes = merge(focused, main);
    cache.set(key, recipes);
    cache.set(lastKey, key);
    return { recipes, fromCache: false };
  }

  cache.set(key, main);
  cache.set(lastKey, key);
  focusedSearch.then((late) => cache.set(key, merge(late, main))).catch(() => {});
  return { recipes: main, fromCache: false, partial: true };
}

module.exports = { candidateRecipes };
