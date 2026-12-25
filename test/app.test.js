// Runs against memory, and against a real MongoDB when TEST_MONGODB_URI is set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';
import { createApp } from '../server/app.js';
import { memoryRepo } from '../shared/memoryRepo.js';
import { mongoRepo, mongoUri, prepareIndexes } from '../server/mongoRepo.js';
import { slackNotifier } from '../server/slack.js';

const uri = process.env.TEST_MONGODB_URI;
async function setup(t, options = {}) {
  const posts = [];
  let repo = memoryRepo();
  if (uri) {
    const client = await new MongoClient(uri).connect();
    const db = client.db(`test_${Date.now()}_${Math.random().toString(36).slice(2)}`);
    await prepareIndexes(db);
    repo = mongoRepo(db);
    t.after(async () => { await db.dropDatabase(); await client.close(); });
  }
  const app = createApp({
    repo, notify: async (m) => { posts.push(m); return 'sent'; }, slackOn: true, teamCode: 'tea', secure: false, ...options,
  });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const client = () => {
    let cookie = '';
    return async (method, url, body) => {
      const res = await fetch(base + url, {
        method, headers: { cookie, ...(method !== 'GET' && { 'Content-Type': 'application/json' }) },
        body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return { status: res.status, body: await res.json() };
    };
  };
  const join = async (name) => {
    const c = client();
    const r = await c('POST', '/signup', { name, email: `${name.split(' ')[0]}@example.com`, password: 'password1', teamCode: 'tea' });
    assert.equal(r.status, 200);
    return c;
  };
  return { posts, client, join, base };
}

test('booking without approval counts at once and posts the dates', async (t) => {
  const { posts, join } = await setup(t);
  const a = await join('Asha <!channel>');
  const r = await a('POST', '/leaves', { from: '2099-01-05', to: '2099-01-07' });
  assert.deepEqual(r.body, { status: 'booked', slack: 'sent' });
  assert.deepEqual(posts, ['Asha &lt;!channel&gt; is on holiday from 5 Jan to 7 Jan 2099.']);
  assert.equal((await a('POST', '/leaves', { from: '2099-01-07', to: '2099-01-08' })).status, 400);
  assert.equal((await a('POST', '/leaves', { from: '2099-01-10', to: '2099-01-11' })).status, 400, 'weekend only');
  await a('POST', '/leaves', { from: '2020-01-06', to: '2020-01-06' });
  assert.equal(posts.length, 1, 'past holidays are not announced');
  const { body } = await a('GET', '/state');
  await a('DELETE', `/leaves/${body.leaves.find((l) => l.from === '2099-01-05').id}`);
  assert.match(posts[1], /cancelled their holiday: 5 Jan to 7 Jan 2099/);
});

test('optional approval: only the chosen teammate can answer, once', async (t) => {
  const { posts, join } = await setup(t);
  const a = await join('asha'); const b = await join('bina'); const c = await join('chand');
  const { body: s } = await b('GET', '/state');
  assert.equal((await a('PUT', '/settings', { name: 'asha', needsApproval: true })).status, 400);
  assert.equal((await a('PUT', '/settings', { name: 'asha', yearly: 18, monthly: 1.5, needsApproval: true, approverId: s.meId })).status, 200);
  assert.equal((await a('POST', '/leaves', { from: '2099-01-05', to: '2099-01-05' })).body.status, 'pending');
  assert.equal(posts.length, 0);
  const { id } = (await a('GET', '/state')).body.leaves[0];
  assert.equal((await a('POST', `/leaves/${id}/decision`, { approve: true })).status, 403);
  assert.equal((await c('POST', `/leaves/${id}/decision`, { approve: true })).status, 403);
  assert.equal((await c('DELETE', `/leaves/${id}`)).status, 404);
  assert.equal((await b('POST', `/leaves/${id}/decision`, { approve: true })).body.slack, 'sent');
  assert.equal((await b('POST', `/leaves/${id}/decision`, { approve: false })).status, 409);
  assert.equal((await a('GET', '/state')).body.leaves[0].status, 'booked');
});

test('accounts: team code, sign in, sign out, no private fields', async (t) => {
  const { client, join, base } = await setup(t);
  const a = await join('asha');
  const text = JSON.stringify((await a('GET', '/state')).body);
  assert.ok(!text.includes('example.com') && !text.includes('password'));
  const x = client();
  assert.equal((await x('GET', '/state')).status, 401);
  assert.equal((await x('POST', '/signup', { name: 'x', email: 'x@x.io', password: 'password1', teamCode: 'no' })).status, 403);
  assert.equal((await x('POST', '/signup', { name: 'x', email: 'ASHA@example.com', password: 'password1', teamCode: 'tea' })).status, 409);
  assert.equal((await x('POST', '/login', { email: 'asha@example.com', password: 'password2' })).status, 401);
  assert.equal((await x('POST', '/login', { email: { $ne: null }, password: 'password2' })).status, 400);
  assert.equal((await x('POST', '/login', { email: 'asha@example.com', password: 'password1' })).status, 200);
  assert.equal((await x('GET', '/state')).status, 200);
  await x('POST', '/logout');
  assert.equal((await x('GET', '/state')).status, 401);
  assert.equal((await fetch(`${base}/login`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status, 415);
});

test('login tries are limited', async (t) => {
  const { client } = await setup(t, { authLimit: 2 });
  const x = client();
  const go = async () => (await x('POST', '/login', { email: 'q@q.io', password: 'password1' })).status;
  assert.deepEqual([await go(), await go(), await go()], [401, 401, 429]);
});

test('a Slack failure is reported, not thrown', async () => {
  assert.equal(await slackNotifier('http://127.0.0.1:1/')('hi'), 'failed');
  assert.equal(await slackNotifier('')('hi'), 'off');
});

test('the database password is placed in the connection string', () => {
  assert.equal(mongoUri(' mongodb+srv://u:<db_password>@h/ ', ' a$&/b '), 'mongodb+srv://u:a%24%26%2Fb@h/');
  assert.equal(mongoUri('mongodb://localhost', undefined), 'mongodb://localhost');
  assert.throws(() => mongoUri('mongodb+srv://u:<db_password>@h/', ''), /MONGODB_PASSWORD/);
});
