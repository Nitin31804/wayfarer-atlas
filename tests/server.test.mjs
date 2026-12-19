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

const {
  app,
  clearMemoryCache,
  db,
  escapeCsvCell,
  extractJsonObject,
  getCached,
  parseCookies,
  sanitizeOverpassString,
  setCached,
  validateTripPayload,
  verifySessionToken,
} = await import('../server/index.mjs');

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
  assert.deepEqual(await cfgRes.json(), { inviteRequired: true, demoEnabled: true });
  assert.ok(healthRes.headers.get('content-security-policy')?.includes("script-src 'self'"));
  assert.ok(healthRes.headers.get('permissions-policy')?.includes('geolocation=(self)'));
});

test('auth allows signup without beta code, enforces beta code at login, and blocks duplicate 409', async () => {
  const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(unauthMe.status, 401);

  // Signup works without accessCode, and must NOT issue a session cookie while BETA_ACCESS_CODE is active
  const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alice',
      gmail: 'alice@gmail.com',
      nativeCountry: 'India',
      password: 'password123',
    }),
  });
  assert.equal(signupRes.status, 201);
  assert.equal(extractCookieHeader(signupRes), '');
  const signupBody = await signupRes.json();
  assert.equal(signupBody.requiresLogin, true);

  const dupRes = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alice',
      gmail: 'alice@gmail.com',
      nativeCountry: 'India',
      password: 'password123',
    }),
  });
  assert.equal(dupRes.status, 409);

  // Login still strictly enforces BETA_ACCESS_CODE
  const badBetaLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gmail: 'alice@gmail.com',
      password: 'password123',
      accessCode: 'WRONG-CODE',
    }),
  });
  assert.equal(badBetaLogin.status, 403);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gmail: 'alice@gmail.com',
      password: 'password123',
      accessCode: 'TEST-BETA-CODE',
    }),
  });
  assert.equal(loginRes.status, 200);
  const cookie = extractCookieHeader(loginRes);
  assert.match(cookie, /wayfarer_session=/);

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

  // Simulate persisted expired entry in SQLite and clear memory cache to force DB read
  db.prepare('UPDATE poi_cache SET expires_at = ? WHERE cache_key = ?').run(
    Date.now() - 5000,
    'short-lived-key'
  );
  clearMemoryCache();
  assert.equal(getCached('short-lived-key'), null);
  assert.equal(
    db.prepare('SELECT cache_key FROM poi_cache WHERE cache_key = ?').get('short-lived-key'),
    undefined
  );

  setCached('expired-direct', { url: null }, 1000);
  db.prepare('UPDATE poi_cache SET expires_at = ? WHERE cache_key = ?').run(
    Date.now() - 1000,
    'expired-direct'
  );
  clearMemoryCache();
  assert.equal(getCached('expired-direct'), null);

  db.prepare(
    'INSERT OR REPLACE INTO poi_cache (cache_key, payload_json, updated_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run('sqlite-only-expired', JSON.stringify({ url: null }), Date.now() - 100_000, Date.now() - 1000);
  assert.equal(getCached('sqlite-only-expired'), null);
});

test('auth and missing-resource guards return 401/404 cleanly', async () => {
  const unauthTrips = await fetch(`${baseUrl}/api/trips`);
  assert.equal(unauthTrips.status, 401);

  const missingShare = await fetch(`${baseUrl}/api/trips/share/nonexistent-trip-id`);
  assert.equal(missingShare.status, 404);

  const missingVote = await fetch(`${baseUrl}/api/trips/share/nonexistent-trip-id/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stopId: 'stop-1', direction: 'up' }),
  });
  assert.equal(missingVote.status, 404);
});

test('security hardening: malformed cookies, token shape, Overpass escaping, trip payload, and HTTPS cookies', async () => {
  // Malformed cookie percent-encoding must not throw 500
  assert.deepEqual(parseCookies({ headers: { cookie: 'bad=%E0%A4%A; ok=hello' } }), { ok: 'hello' });
  const badCookieRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: 'wayfarer_session=%E0%A4%A' },
  });
  assert.equal(badCookieRes.status, 401);

  // Strict session token format (exactly two non-empty parts)
  assert.equal(verifySessionToken('abc'), null);
  assert.equal(verifySessionToken('abc.'), null);
  assert.equal(verifySessionToken('.abc'), null);
  assert.equal(verifySessionToken('a.b.c'), null);

  // Overpass QL sanitization preserves legitimate names and strips injection chars
  assert.equal(sanitizeOverpassString('Japan"][admin_level="2"];node;("'), 'Japanadminlevel2node(');
  assert.equal(sanitizeOverpassString("Côte d'Ivoire"), "Côte d'Ivoire");
  assert.equal(sanitizeOverpassString('Timor-Leste\\test'), 'Timor-Lestetest');

  // Trip payload validation rejects arrays/primitives and drops unknown keys
  assert.equal(validateTripPayload(['not', 'an', 'object']), null);
  assert.equal(validateTripPayload('string'), null);
  assert.deepEqual(
    validateTripPayload({ days: 5, currency: 'JPY', evilKey: 'drop-me', stops: [{ id: '1', name: 'Tokyo', kind: 'place' }] }),
    { days: 5, currency: 'JPY', stops: [{ id: '1', name: 'Tokyo', kind: 'place' }] }
  );

  // Cookie omits Secure on plain HTTP and sets Secure behind HTTPS proxy
  const httpLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gmail: 'demo@gmail.com', password: 'demo123', accessCode: 'TEST-BETA-CODE' }),
  });
  const httpSetCookie = httpLogin.headers.getSetCookie?.()?.[0] || '';
  assert.doesNotMatch(httpSetCookie, /;\s*Secure/i);
  const demoCookie = extractCookieHeader(httpLogin);

  const httpsLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' },
    body: JSON.stringify({ gmail: 'demo@gmail.com', password: 'demo123', accessCode: 'TEST-BETA-CODE' }),
  });
  const httpsSetCookie = httpsLogin.headers.getSetCookie?.()?.[0] || '';
  assert.match(httpsSetCookie, /;\s*Secure/i);

  // POST /api/trips rejects array payload
  const arrayTrip = await fetch(`${baseUrl}/api/trips`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: demoCookie },
    body: JSON.stringify({ title: 'Bad Trip', countryName: 'Japan', payload: ['oops'] }),
  });
  assert.equal(arrayTrip.status, 400);

  // Transactional delete cleans up trip_votes and trip_voter_log
  const createRes = await fetch(`${baseUrl}/api/trips`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: demoCookie },
    body: JSON.stringify({ title: 'Cascade Check', countryName: 'Italy', payload: { days: 2, stops: [] } }),
  });
  const { trip } = await createRes.json();
  await fetch(`${baseUrl}/api/trips/share/${trip.id}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stopId: 's1', direction: 'up' }),
  });
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM trip_votes WHERE trip_id = ?').get(trip.id).n === 1);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM trip_voter_log WHERE trip_id = ?').get(trip.id).n === 1);
  await fetch(`${baseUrl}/api/trips/${trip.id}`, {
    method: 'DELETE',
    headers: { Cookie: demoCookie },
  });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM trip_votes WHERE trip_id = ?').get(trip.id).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM trip_voter_log WHERE trip_id = ?').get(trip.id).n, 0);
});
