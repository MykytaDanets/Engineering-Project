const Pantry = require('../models/Pantry');
const User = require('../models/User');
const Household = require('../models/Household');
const { sendEmail, emailEnabled, clientUrl, escapeHtml } = require('./email');
const { capitalize } = require('./pantryItem');
const { ownPremium } = require('./plan');
const { searchRecipes } = require('./spoonacular');
const { rankRecipes } = require('./matching');

const REMIND_DAYS = 2;//today up to the day after tomorrow
const DAY_MS = 86400000;
const EMAIL_RECIPES = 3;
const MAX_SEARCHES = 10;//per run, the free Spoonacular plan has 50 points a day
const SEND_GAP_MS = 600;//resend allows 2 requests per second

const startOfUtcDay = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const whenText = (days) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);

async function recipientsFor(ownerId) {
  const household = await Household.findById(ownerId).select('members');
  const users = await User.find(household
    ? { _id: { $in: household.members.map((m) => m.userId) } }
    : { _id: ownerId, householdId: null }
  ).select('name email emailReminders preferences subscriptionStatus graceUntil');
  if (!users.some(ownPremium)) return [];
  return users.filter((u) => u.emailReminders !== false);
}

//has to suit everyone who gets the email
function sharedPreferences(users) {
  const all = (pick) => [...new Set(users.flatMap(pick).filter(Boolean))];
  return { diet: all((u) => u.preferences?.diet).join(','), intolerances: all((u) => u.preferences?.intolerances ?? []) };
}

async function recipesFor(due, pantryItems, users) {
  const names = [...new Set(due.map((d) => d.name.toLowerCase().trim()))];
  const recipes = await searchRecipes(names, sharedPreferences(users), EMAIL_RECIPES * 2);
  return rankRecipes(recipes, pantryItems).filter((r) => r.expiring.length).slice(0, EMAIL_RECIPES);
}

function buildEmail(user, due, recipes) {
  const url = clientUrl();
  const recipeLink = (r) => `${url}/recipes?open=${r.id}`;
  const uses = (r) => `uses ${r.expiring.join(', ')}`;
  const lines = due.map((d) => `${capitalize(d.name)} – ${whenText(d.days)}`);
  const subject = due.length === 1
    ? `${capitalize(due[0].name)} expires ${whenText(due[0].days)}`
    : `${due.length} items in your pantry expire soon`;

  const text = [
    `Hi ${user.name},`,
    '',
    'These items in your pantry expire soon:',
    ...lines.map((l) => `- ${l}`),
    '',
    ...(recipes.length ? ['Recipes that use them:', ...recipes.map((r) => `- ${r.title} (${uses(r)}): ${recipeLink(r)}`), ''] : []),
    `Find more recipes: ${url}/recipes`,
    '',
    `You can turn these emails off on the Settings page: ${url}/settings`,
  ].join('\n');

  const html = `
    <p>Hi ${escapeHtml(user.name)},</p>
    <p>These items in your pantry expire soon:</p>
    <ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>
    ${recipes.length ? `<p>Recipes that use them:</p>
    <ul>${recipes.map((r) => `<li><a href="${recipeLink(r)}">${escapeHtml(r.title)}</a> (${escapeHtml(uses(r))})</li>`).join('')}</ul>` : ''}
    <p><a href="${url}/recipes">Find more recipes</a></p>
    <p style="color:#6b7280;font-size:12px">You can turn these emails off on the <a href="${url}/settings">Settings page</a>.</p>`;

  return { subject, text, html };
}

async function sendExpiryReminders(now = new Date()) {
  const today = startOfUtcDay(now);
  const from = new Date(today);
  const to = new Date(today + (REMIND_DAYS + 1) * DAY_MS);
  const dryRun = !emailEnabled();
  const stats = { pantries: 0, emails: 0, failed: 0, items: 0, dryRun };

  const pantries = await Pantry.find({
    items: { $elemMatch: { expiryDate: { $gte: from, $lt: to }, reminded: { $ne: true } } },
  });
  stats.pantries = pantries.length;

  let searchesLeft = dryRun ? 0 : MAX_SEARCHES;

  for (const pantry of pantries) {
    const due = pantry.items
      .filter((i) => i.expiryDate >= from && i.expiryDate < to && !i.reminded)
      .map((i) => ({ item: i, name: i.name, days: Math.round((startOfUtcDay(i.expiryDate) - today) / DAY_MS) }))
      .sort((a, b) => a.days - b.days);

    const users = await recipientsFor(pantry.userId);
    let recipes = [];
    if (users.length && searchesLeft > 0) {
      searchesLeft--;
      try {
        recipes = await recipesFor(due, pantry.items, users);
      } catch (err) {
        searchesLeft = 0;
        console.error('Recipes for expiry emails failed:', err.response?.status ?? err.code ?? 'unknown error');
      }
    }

    let sent = 0;
    for (const user of users) {
      try {
        await sendEmail({ to: user.email, ...buildEmail(user, due, recipes) });
        sent++;
        stats.emails++;
      } catch (err) {
        stats.failed++;
        console.error(`Expiry email to user ${user._id} failed:`, err.message);
      }
      if (!dryRun) await wait(SEND_GAP_MS);
    }

    if (dryRun || (users.length && !sent)) continue;
    due.forEach((d) => { d.item.reminded = true; });
    stats.items += due.length;
    await pantry.save();
  }

  return stats;
}

module.exports = { sendExpiryReminders };
