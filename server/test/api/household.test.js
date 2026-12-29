const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { useApi, newUser, mailTo, stripe, food, PASSWORD } = require('./helpers');
const Pantry = require('../../models/Pantry');
const User = require('../../models/User');

useApi();

const names = async (user) => (await user.get('/pantry')).body.map((i) => i.name);

async function householdOf(count = 2) {
  const owner = await newUser({ premium: true });
  await owner.post('/pantry/items', food('Shared milk'));
  const { inviteCode } = (await owner.post('/household', { name: 'Flat 4B' })).body.household;
  const members = [];
  for (let i = 1; i < count; i++) {
    const member = await newUser();
    await member.post('/pantry/items', food('Own bread'));
    await member.post('/household/join', { code: inviteCode });
    members.push(member);
  }
  return { owner, members, inviteCode };
}

describe('membership', () => {
  test('starting one needs Premium, joining does not', async () => {
    const free = await newUser();
    assert.equal((await free.post('/household', { name: 'X' })).body.code, 'PREMIUM_REQUIRED');
    const {
      members: [member],
    } = await householdOf();
    assert.deepEqual(await names(member), ['Shared milk']);
    assert.equal((await member.get('/billing/status')).body.viaHousehold, true);
  });

  test('at most 6 members', async () => {
    const { inviteCode } = await householdOf(6);
    const res = await (await newUser()).post('/household/join', { code: inviteCode });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /full/);
  });

  test('a member who leaves gets the own pantry back', async () => {
    const {
      members: [member],
      owner,
    } = await householdOf();
    await member.post('/household/leave');
    assert.deepEqual(await names(member), ['Own bread']);
    assert.deepEqual(await names(owner), ['Shared milk']);
    assert.equal((await member.get('/billing/status')).body.plan, 'free');
  });

  test('when the owner leaves, the next member takes over', async () => {
    const {
      owner,
      members: [member],
    } = await householdOf();
    await owner.post('/household/leave');
    const { household } = (await member.get('/household')).body;
    assert.equal(household.isOwner, true);
    assert.deepEqual(await names(member), ['Shared milk']);
    assert.deepEqual(await names(owner), []);
  });

  test('the last member keeps the shared data', async () => {
    const { owner } = await householdOf(1);
    await owner.post('/household/leave');
    assert.deepEqual(await names(owner), ['Shared milk']);
  });

  test('only the owner removes members and changes the code', async () => {
    const {
      owner,
      members: [member],
      inviteCode,
    } = await householdOf();
    assert.equal((await member.delete(`/household/members/${owner.id}`)).status, 403);
    assert.equal((await member.post('/household/invite')).status, 403);
    assert.notEqual((await owner.post('/household/invite')).body.household.inviteCode, inviteCode);
    assert.equal((await owner.delete(`/household/members/${member.id}`)).status, 200);
    assert.deepEqual(await names(member), ['Own bread']);
  });
});

describe('invite emails', () => {
  test('contain the code and need a confirmed sender', async () => {
    const { owner, inviteCode } = await householdOf();
    assert.equal((await owner.post('/household/invite-email', { email: 'friend@example.com' })).status, 200);
    assert.match((await mailTo('friend@example.com', 'invited')).text, new RegExp(inviteCode));
    await User.updateOne({ _id: owner.id }, { emailVerified: false });
    assert.equal((await owner.post('/household/invite-email', { email: 'friend@example.com' })).status, 403);
  });

  test('at most 10 a day', async () => {
    const { owner } = await householdOf();
    for (let i = 0; i < 10; i++)
      assert.equal((await owner.post('/household/invite-email', { email: `f${i}@example.com` })).status, 200);
    assert.equal((await owner.post('/household/invite-email', { email: 'f11@example.com' })).status, 429);
  });
});

describe('account data', () => {
  test('the export has no secrets and no data about other members', async () => {
    const {
      owner,
      members: [member],
    } = await householdOf();
    const { body } = await member.get('/auth/me/export');
    assert.equal(body.pantry.items[0].name, 'Own bread');
    assert.equal(body.household.pantry.items[0].name, 'Shared milk');
    const text = JSON.stringify(body);
    assert.equal(text.includes(owner.email), false);
    assert.equal(/"password"|verifyToken|resetToken/.test(text), false);
  });

  test('deleting needs the password and keeps what others share', async () => {
    const {
      owner,
      members: [member],
    } = await householdOf();
    assert.equal((await owner.delete('/auth/me', { password: 'wrong' })).status, 403);
    assert.equal((await owner.delete('/auth/me', { password: PASSWORD })).status, 200);
    assert.equal((await owner.get('/pantry')).status, 401);
    assert.equal((await member.get('/household')).body.household.isOwner, true);
    assert.deepEqual(await names(member), ['Shared milk']);
    await member.delete('/auth/me', { password: PASSWORD });
    assert.equal(await Pantry.countDocuments(), 0);
  });

  test('nothing is deleted when Stripe fails', async () => {
    const user = await newUser();
    await user.post('/billing/checkout');
    stripe.state.failNext = new Error('Stripe is down');
    assert.equal((await user.delete('/auth/me', { password: PASSWORD })).status, 502);
    assert.equal((await user.get('/pantry')).status, 200);
    assert.equal((await user.delete('/auth/me', { password: PASSWORD })).status, 200);
  });
});
