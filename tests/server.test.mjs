import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wayfarer-test-'));
process.env.WAYFARER_DATA_DIR = tmpDir;
process.env.WAYFARER_NO_LISTEN = '1';
process.env.BETA_ACCESS_CODE = 'TEST-BETA-CODE';
process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef';
process.env.NODE_ENV = 'test';

const { app, db, escapeCsvCell, extractJsonObject, getCached, setCached } = await import(
  '../server/index.mjs'
);

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function extractCookieHeader(res) {
  const setCookie = res.headers.getSetCookie?.() || [];
  return setCookie.map((c) => c.split(';')[0]).join('; ');
}

test('health and auth config endpoints respond cleanly', async () => {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.deepEqual(health, { ok: true, mode: 'sqlite-wal' });

  const cfgRes = await fetch(`${baseUrl}/api/auth/config`);
  assert.equal(cfgRes.status, 200);
  assert.deepEqual(await cfgRes.json(), { inviteRequired: true });
});

test('auth enforces beta code, password policy, signup, duplicate 409, and login', async () => {
  const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(unauthMe.status, 401);

  const badBeta = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alice',
      gmail: 'alice@gmail.com',
      nativeCountry: 'India',
      password: 'password123',
      accessCode: 'WRONG-CODE',
    }),
  });
  assert.equal(badBeta.status, 403);

  const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alice',
      gmail: 'alice@gmail.com',
      nativeCountry: 'India',
      password: 'password123',
      accessCode: 'TEST-BETA-CODE',
    }),
  });
  assert.equal(signupRes.status, 201);
  const cookie = extractCookieHeader(signupRes);
  assert.match(cookie, /wayfarer_session=/);

  const dupRes = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alice',
      gmail: 'alice@gmail.com',
      nativeCountry: 'India',
      password: 'password123',
      accessCode: 'TEST-BETA-CODE',
    }),
  });
  assert.equal(dupRes.status, 409);

  const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(meRes.status, 200);
  const meData = await meRes.json();
  assert.equal(meData.user.gmail, 'alice@gmail.com');
});

test('saved trips CRUD enforces user isolation and single-vote guard on shared trips', async () => {
  const aliceLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gmail: 'alice@gmail.com',
      password: 'password123',
      accessCode: 'TEST-BETA-CODE',
    }),
  });
  assert.equal(aliceLogin.status, 200);
  const aliceCookie = extractCookieHeader(aliceLogin);

  const demoLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gmail: 'demo@gmail.com',
      password: 'demo123',
      accessCode: 'TEST-BETA-CODE',
    }),
  });
  assert.equal(demoLogin.status, 200);
  const demoCookie = extractCookieHeader(demoLogin);

  const createRes = await fetch(`${baseUrl}/api/trips`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
    body: JSON.stringify({
      title: 'Kyoto Weekend',
      countryName: 'Japan',
      payload: { days: 3, cities: ['Kyoto'] },
    }),
  });
  assert.equal(createRes.status, 201);
  const { trip } = await createRes.json();

  // Demo user cannot delete Alice's trip
  const crossDelete = await fetch(`${baseUrl}/api/trips/${trip.id}`, {
    method: 'DELETE',
    headers: { Cookie: demoCookie },
  });
  assert.equal(crossDelete.status, 404);

  // Anonymous voter gets a signed voter cookie and cannot spam duplicate upvotes
  const vote1 = await fetch(`${baseUrl}/api/trips/share/${trip.id}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stopId: 'stop-1', direction: 'up' }),
  });
  assert.equal(vote1.status, 200);
  const v1Data = await vote1.json();
  assert.equal(v1Data.up, 1);
  assert.equal(v1Data.down, 0);
  const voterCookie = extractCookieHeader(vote1);
  assert.match(voterCookie, /wayfarer_voter=/);

  const dupVote = await fetch(`${baseUrl}/api/trips/share/${trip.id}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: voterCookie },
    body: JSON.stringify({ stopId: 'stop-1', direction: 'up' }),
  });
  assert.equal(dupVote.status, 200);
  const dupData = await dupVote.json();
  assert.equal(dupData.up, 1);
  assert.equal(dupData.duplicate, true);

  // Switching vote from up -> down updates counts atomically
  const switchVote = await fetch(`${baseUrl}/api/trips/share/${trip.id}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: voterCookie },
    body: JSON.stringify({ stopId: 'stop-1', direction: 'down' }),
  });
  assert.equal(switchVote.status, 200);
  const switchData = await switchVote.json();
  assert.equal(switchData.up, 0);
  assert.equal(switchData.down, 1);

  const aliceDelete = await fetch(`${baseUrl}/api/trips/${trip.id}`, {
    method: 'DELETE',
    headers: { Cookie: aliceCookie },
  });
  assert.equal(aliceDelete.status, 200);
});

test('CSV export neutralizes formula injection and AI plan validates prompts', async () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
  assert.equal(escapeCsvCell('Tokyo, Japan'), '"Tokyo, Japan"');

  const parsed = extractJsonObject('```json\n{"country":"Japan","days":5}\n```');
  assert.deepEqual(parsed, { country: 'Japan', days: 5 });

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gmail: 'demo@gmail.com',
      password: 'demo123',
      accessCode: 'TEST-BETA-CODE',
    }),
  });
  const cookie = extractCookieHeader(loginRes);

  const emptyAi = await fetch(`${baseUrl}/api/ai/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ prompt: '   ' }),
  });
  assert.equal(emptyAi.status, 400);

  const fallbackAi = await fetch(`${baseUrl}/api/ai/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ prompt: '5-day Japan trip' }),
  });
  assert.equal(fallbackAi.status, 200);
  const aiBody = await fallbackAi.json();
  assert.equal(typeof aiBody.llm, 'boolean');
});

test('poi_cache honors per-entry ttlMs expiration on SQLite reads', async () => {
  setCached('short-lived-key', { ok: true }, 1000);
  assert.deepEqual(getCached('short-lived-key'), { ok: true });

  // Simulate persisted expired entry in SQLite
  db.prepare('UPDATE poi_cache SET expires_at = ? WHERE cache_key = ?').run(
    Date.now() - 5000,
    'short-lived-key'
  );
  // Force SQLite read path by using a fresh cache check via DB eviction
  const row = db.prepare('SELECT cache_key FROM poi_cache WHERE cache_key = ?').get('short-lived-key');
  assert.equal(row.cache_key, 'short-lived-key');

  setCached('expired-direct', { url: null }, 1000);
  db.prepare('UPDATE poi_cache SET expires_at = ? WHERE cache_key = ?').run(
    Date.now() - 1000,
    'expired-direct'
  );
  // Clear memory layer indirectly by reading an unrelated row; directly test expired SQLite row
  db.prepare(
    'INSERT OR REPLACE INTO poi_cache (cache_key, payload_json, updated_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run('sqlite-only-expired', JSON.stringify({ url: null }), Date.now() - 100_000, Date.now() - 1000);
  assert.equal(getCached('sqlite-only-expired'), null);
});
