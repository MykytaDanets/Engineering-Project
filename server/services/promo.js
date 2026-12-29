const PromoStat = require('../models/PromoStat');
const { SPONSORED_RECIPES, PARTNERS } = require('../config/promo');
const { isPremium } = require('../utils/plan');
const { rankRecipes } = require('../utils/matching');

const MIN_SPONSORED_MATCH = 30;

function suitsPreferences(recipe, { diet = '', intolerances = [] } = {}) {
  return (!diet || recipe.diets.includes(diet)) && !intolerances.some((i) => recipe.contains.includes(i));
}

function pickSponsored(user, pantryItems) {
  if (isPremium(user)) return null;
  const suitable = SPONSORED_RECIPES.filter((r) => suitsPreferences(r, user.preferences));
  const [best] = rankRecipes(suitable, pantryItems);
  if (!best || best.matchPercent < MIN_SPONSORED_MATCH) return null;
  return { ...best, sponsor: suitable.find((r) => r.id === best.id).sponsor };
}

function targetUrl(kind, id, query) {
  if (kind === 'sponsored') return SPONSORED_RECIPES.find((r) => String(r.id) === id)?.sponsorUrl;
  if (kind === 'partner' && query) return PARTNERS.find((p) => p.id === id)?.link(query);
  return undefined;
}

async function count(kind, targetId, field) {
  const day = new Date().toISOString().slice(0, 10);
  try {
    await PromoStat.updateOne({ day, kind, targetId: String(targetId) }, { $inc: { [field]: 1 } }, { upsert: true });
  } catch (err) {
    console.error('Promo stat not saved:', err.message);
  }
}

//views and clicks per sponsored recipe and partner
const promoStats = () =>
  PromoStat.aggregate([
    { $group: { _id: { kind: '$kind', id: '$targetId' }, views: { $sum: '$views' }, clicks: { $sum: '$clicks' } } },
    { $project: { _id: 0, kind: '$_id.kind', id: '$_id.id', views: 1, clicks: 1 } },
    { $sort: { kind: 1, clicks: -1 } },
  ]);

module.exports = { pickSponsored, targetUrl, count, promoStats };
