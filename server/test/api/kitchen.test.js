const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { useApi, newUser, scanPhoto, reader, spoonacular, rawRecipe, food, inDays } = require('./helpers');

useApi();

const WEEK = '2026-12-28';
const listNames = (res) => res.body.items.map((i) => i.name);

describe('pantry', () => {
  test('add, edit and remove', async () => {
    const user = await newUser();
    const { body: item } = await user.post('/pantry/items', food('Milk', { expiryDate: inDays(2) }));
    const edited = await user.put(`/pantry/items/${item._id}`, food('Oat milk', { quantity: 2 }));
    assert.deepEqual([edited.body.name, edited.body.quantity, edited.body.expiryDate], ['Oat milk', 2, null]);
    assert.equal((await user.delete(`/pantry/items/${item._id}`)).status, 200);
    assert.deepEqual((await user.get('/pantry')).body, []);
  });

  test('several items can be removed at once', async () => {
    const user = await newUser();
    const ids = [];
    for (const name of ['Milk', 'Bread', 'Rice']) ids.push((await user.post('/pantry/items', food(name))).body._id);
    assert.equal((await user.post('/pantry/items/remove', { ids: ids.slice(0, 2) })).body.removed, 2);
    assert.deepEqual(
      (await user.get('/pantry')).body.map((i) => i.name),
      ['Rice'],
    );
    assert.equal((await user.post('/pantry/items/remove', { ids: [] })).status, 400);
  });

  test('two people changing it at once lose nothing', async () => {
    const user = await newUser();
    const { body: old } = await user.post('/pantry/items', food('Old bread'));
    const { body: milk } = await user.post('/pantry/items', food('Milk'));
    const results = await Promise.all([
      user.post('/pantry/items/remove', { ids: [old._id] }),
      user.post('/pantry/items', food('Rice')),
      user.put(`/pantry/items/${milk._id}`, food('Milk', { quantity: 7 })),
      user.post('/receipts/confirm', { items: [food('Eggs')] }),
    ]);
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 201, 200, 200],
    );
    const pantry = (await user.get('/pantry')).body.map((i) => `${i.name} ${i.quantity}`).sort();
    assert.deepEqual(pantry, ['Eggs 1', 'Milk 7', 'Rice 1']);
  });

  test('refuses made-up units and other people’s items', async () => {
    const [user, other] = [await newUser(), await newUser()];
    assert.equal((await user.post('/pantry/items', food('Milk', { unit: 'banana' }))).status, 400);
    const { body: item } = await user.post('/pantry/items', food('Milk'));
    await other.post('/pantry/items', food('Bread'));
    assert.equal((await other.delete(`/pantry/items/${item._id}`)).status, 404);
  });
});

describe('recipes', () => {
  test('a pantry change scores the last search again, refresh searches', async () => {
    spoonacular.recipes = [
      rawRecipe(101, [
        ['milk', 1, 'l'],
        ['rice', 100, 'g'],
      ]),
    ];
    const user = await newUser();
    await user.post('/pantry/items', food('milk', { unit: 'L' }));
    assert.equal((await user.get('/recipes')).body.recipes[0].matchPercent, 50);
    await user.post('/pantry/items', food('rice', { unit: 'kg' }));
    const again = (await user.get('/recipes')).body;
    assert.deepEqual([again.recipes[0].matchPercent, again.outdated, spoonacular.searches], [100, true, 1]);
    await user.get('/recipes?fresh=1');
    assert.equal(spoonacular.searches, 2);
  });

  test('Free gets 10 searches a day, Premium has no limit', async () => {
    const usage = { searchesDay: new Date().toISOString().slice(0, 10), searchesCount: 10 };
    const free = await newUser({ usage });
    const premium = await newUser({ premium: true, usage });
    for (const user of [free, premium]) await user.post('/pantry/items', food('kale'));
    const res = await free.get('/recipes');
    assert.deepEqual([res.status, res.body.code], [429, 'LIMIT_REACHED']);
    assert.equal((await premium.get('/recipes')).status, 200);
  });

  test('sponsored recipes are for Free only', async () => {
    const [free, premium] = [await newUser(), await newUser({ premium: true })];
    for (const user of [free, premium]) {
      await user.post('/pantry/items', food('rice', { unit: 'kg' }));
      await user.post('/pantry/items', food('onion', { quantity: 5 }));
      await user.post('/pantry/items', food('carrot', { quantity: 5 }));
    }
    assert.ok((await free.get('/recipes')).body.sponsored.sponsor);
    assert.equal((await premium.get('/recipes')).body.sponsored, null);
  });

  test('details have ingredients, partner shops and the sponsor', async () => {
    spoonacular.recipes = [rawRecipe(104, [['milk', 250, 'ml']], { summary: '<b>Good</b> soup' })];
    const user = await newUser();
    const { body } = await user.get('/recipes/104/info');
    assert.deepEqual([body.title, body.summary, body.ingredients, body.sponsor], ['Recipe 104', 'Good soup', ['milk'], null]);
    assert.equal(body.partners[0].id, 'amazon');
    assert.equal((await user.get('/recipes/9000000001/info')).body.sponsor, 'Demo Pasta');
    assert.equal((await user.get('/recipes/105/info')).status, 404);
    assert.equal((await user.get('/recipes/abc/info')).status, 400);
  });

  test('cooking subtracts from the pantry', async () => {
    spoonacular.recipes = [rawRecipe(102, [['milk', 250, 'ml']])];
    const user = await newUser();
    await user.post('/pantry/items', food('milk', { unit: 'L' }));
    assert.equal((await user.post('/recipes/102/cook', { servings: 2 })).status, 200);
    assert.equal((await user.get('/pantry')).body[0].quantity, 0.5);
    assert.equal((await user.post('/recipes/102/cook', { servings: 0 })).status, 400);
  });
});

describe('planner and shopping list', () => {
  test('are part of Premium', async () => {
    const free = await newUser();
    for (const url of ['/planner', '/shopping']) assert.equal((await free.get(url)).body.code, 'PREMIUM_REQUIRED');
  });

  test('diet preferences are saved and checked', async () => {
    const user = await newUser({ premium: true });
    const wanted = { diet: 'vegan', intolerances: ['soy'], servings: 3 };
    assert.equal((await user.put('/planner/preferences', wanted)).status, 200);
    const { body } = await user.get('/planner/preferences');
    assert.deepEqual(body.preferences, wanted);
    assert.ok(body.diets.includes('vegan') && body.intolerances.includes('soy'));
    for (const wrong of [{ diet: 'pizza' }, { intolerances: ['rain'] }, { servings: 0 }]) {
      assert.equal((await user.put('/planner/preferences', { ...wanted, ...wrong })).status, 400);
    }
  });

  test('auto-fill, then a list without what the pantry has', async () => {
    spoonacular.recipes = [
      rawRecipe(103, [
        ['milk', 500, 'ml'],
        ['beef', 200, 'g'],
      ]),
    ];
    const user = await newUser({ premium: true, 'preferences.servings': 2 });
    await user.post('/pantry/items', food('milk', { unit: 'L' }));
    await user.post('/pantry/items', food('buckwheat')); //its own search, the results are cached
    const filled = await user.post('/planner/autofill', { week: WEEK });
    assert.deepEqual([filled.body.filled, filled.body.emptyDays], [1, 7]);
    const list = await user.post('/shopping/generate', { week: WEEK });
    assert.deepEqual(
      list.body.items.map((i) => [i.name, i.quantity, i.unit]),
      [['beef', 400, 'g']],
    );
  });

  test('ingredients without a known aisle are under Other', async () => {
    spoonacular.recipes = [
      rawRecipe(106, [
        ['skewers', 4, '', '?'],
        ['beef', 200, 'g', 'Meat;Frozen'],
        ['twine', 1, '', null],
      ]),
    ];
    const user = await newUser({ premium: true });
    await user.post('/planner/entries', { week: WEEK, day: 1, recipeId: 106, title: 'Kebab' });
    const { body } = await user.post('/shopping/generate', { week: WEEK });
    assert.deepEqual(body.items.map((i) => `${i.name}: ${i.aisle}`).sort(), ['beef: Meat', 'skewers: Other', 'twine: Other']);
  });

  test('moving, changing and removing a meal', async () => {
    const user = await newUser({ premium: true });
    const { body: plan } = await user.post('/planner/entries', { week: WEEK, day: 1, recipeId: 5, title: 'Soup' });
    const url = `/planner/entries/${plan.entries[0]._id}`;
    const moved = await user.patch(url, { week: WEEK, day: 3, servings: 4 });
    assert.deepEqual([moved.body.entries[0].day, moved.body.entries[0].servings], [3, 4]);
    assert.equal((await user.patch(url, { week: WEEK, day: 9 })).status, 400);
    assert.equal((await user.get(`/planner?week=${WEEK}`)).body.entries[0].title, 'Soup');
    assert.deepEqual((await user.get('/planner?week=2027-01-04')).body.entries, []);
    assert.deepEqual((await user.delete(`${url}?week=${WEEK}`)).body.entries, []);
  });

  test('changes sent twice are applied once', async () => {
    const user = await newUser({ premium: true });
    const id = 'a'.repeat(24);
    const ops = [
      { type: 'add', item: { _id: id, name: 'Soap', quantity: 1, unit: 'pcs' } },
      { type: 'check', id, checked: true },
    ];
    await user.post('/shopping/sync', { ops });
    const again = await user.post('/shopping/sync', { ops });
    assert.deepEqual(
      again.body.items.map((i) => [i.name, i.checked]),
      [['Soap', true]],
    );

    const move = { ops: [{ type: 'toPantry', items: [{ id, add: true, ...food('Soap') }] }] };
    await user.post('/shopping/sync', move);
    assert.deepEqual((await user.post('/shopping/sync', move)).body.items, []);
    assert.equal((await user.get('/pantry')).body.length, 1);
  });

  test('two devices syncing at once lose nothing', async () => {
    const user = await newUser({ premium: true });
    await user.post('/shopping/sync', { ops: [] });
    const add = (n) =>
      user.post('/shopping/sync', {
        ops: [{ type: 'add', item: { _id: String(n).repeat(24), name: `Item ${n}`, quantity: 1, unit: 'pcs' } }],
      });
    const results = await Promise.all([1, 2, 3].map(add));
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200, 200],
    );
    assert.deepEqual(listNames(await user.get('/shopping')).sort(), ['Item 1', 'Item 2', 'Item 3']);
  });

  test('broken changes are skipped, too many are refused', async () => {
    const user = await newUser({ premium: true });
    assert.equal((await user.post('/shopping/sync', { ops: [null, { type: 'toPantry', items: [null] }] })).status, 200);
    assert.equal((await user.post('/shopping/sync', { ops: Array(501).fill({}) })).status, 400);
  });
});

describe('receipts', () => {
  const confirm = (user, items) => user.post('/receipts/confirm', { store: 'Lidl', items });

  test('adds products and merges the same ones', async () => {
    const user = await newUser();
    await confirm(user, [food('Milk', { unit: 'L' })]);
    const res = await confirm(user, [food('milk', { unit: 'L' }), food('Bread')]);
    assert.deepEqual([res.body.added, res.body.merged], [1, 1]);
    assert.deepEqual(
      (await user.get('/pantry')).body.map((i) => i.quantity),
      [2, 1],
    );
  });

  test('one wrong product refuses the whole receipt', async () => {
    const user = await newUser();
    assert.equal((await confirm(user, [food('Milk'), food('Bread', { category: 'Toys' })])).status, 400);
    assert.deepEqual((await user.get('/pantry')).body, []);
  });

  test('3 AI scans a month, then the basic reader', async () => {
    const user = await newUser();
    for (let i = 0; i < 3; i++) assert.equal((await scanPhoto(user.token)).body.reader, 'ai');
    const { body } = await scanPhoto(user.token);
    assert.deepEqual([body.reader, body.basic], ['ocr', true]);
  });

  test('a scan the AI could not do is not counted', async () => {
    const user = await newUser();
    reader.aiFails = true;
    assert.equal((await scanPhoto(user.token)).body.reader, 'ocr');
    assert.equal((await user.get('/billing/status')).body.remaining.receipts, 3);
  });

  test('a correction is used next time, also for a badly read line', async () => {
    const user = await newUser();
    await confirm(user, [{ ...food('Cheese', { category: 'Dairy' }), text: 'SER GOUDA', corrected: true }]);
    assert.equal((await scanPhoto(user.token)).body.lines[0].name, 'Cheese');
    reader.aiFails = true;
    const [line] = (await scanPhoto(user.token)).body.lines;
    assert.deepEqual([line.name, line.source], ['Cheese', 'similar']);
    assert.equal((await scanPhoto((await newUser()).token)).body.lines[0].name, 'ser gouoa');
  });

  test('a scan needs a photo', async () => {
    assert.equal((await (await newUser()).post('/receipts/scan', {})).status, 400);
  });
});
