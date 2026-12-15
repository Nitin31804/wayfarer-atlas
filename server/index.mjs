import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = process.env.WAYFARER_DATA_DIR
  ? path.resolve(process.env.WAYFARER_DATA_DIR)
  : path.join(ROOT_DIR, 'data');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DB_PATH = path.join(DATA_DIR, 'wayfarer.db');

// Load .env if present (zero extra dependencies)
const ENV_PATH = path.join(ROOT_DIR, '.env');
if (fs.existsSync(ENV_PATH)) {
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Persistent HMAC secret for HttpOnly session cookies
const SECRET_PATH = path.join(DATA_DIR, '.session-secret');
let SESSION_SECRET = process.env.SESSION_SECRET || '';
if (!SESSION_SECRET) {
  if (fs.existsSync(SECRET_PATH)) {
    SESSION_SECRET = fs.readFileSync(SECRET_PATH, 'utf8').trim();
  } else {
    SESSION_SECRET = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_PATH, SESSION_SECRET, { mode: 0o600 });
  }
}

// Concurrent SQLite database in WAL mode (supports thousands of concurrent readers + safe multi-worker writes)
const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    gmail TEXT NOT NULL UNIQUE,
    native_country TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_users_gmail ON users(gmail);
  CREATE TABLE IF NOT EXISTS saved_trips (
    id TEXT PRIMARY KEY,
    gmail TEXT NOT NULL,
    title TEXT NOT NULL,
    country_name TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_trips_gmail ON saved_trips(gmail);
  CREATE TABLE IF NOT EXISTS trip_votes (
    trip_id TEXT NOT NULL,
    stop_id TEXT NOT NULL,
    up_votes INTEGER NOT NULL DEFAULT 0,
    down_votes INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (trip_id, stop_id)
  );
  CREATE TABLE IF NOT EXISTS trip_voter_log (
    trip_id TEXT NOT NULL,
    stop_id TEXT NOT NULL,
    voter_id TEXT NOT NULL,
    direction TEXT NOT NULL,
    PRIMARY KEY (trip_id, stop_id, voter_id)
  );
  CREATE TABLE IF NOT EXISTS poi_cache (
    cache_key TEXT PRIMARY KEY,
    payload_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    expires_at INTEGER
  );
`);

try {
  db.exec('ALTER TABLE poi_cache ADD COLUMN expires_at INTEGER');
} catch {
  // column already exists on new databases
}

// Ensure a ready-to-use demo traveler account exists
const demoExists = db.prepare('SELECT id FROM users WHERE gmail = ?').get('demo@gmail.com');
if (!demoExists) {
  db.prepare(
    'INSERT INTO users (id, name, gmail, native_country, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    'Demo Traveler',
    'demo@gmail.com',
    'India',
    hashPassword('demo123'),
    new Date().toISOString()
  );
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash).split(':');
  if (!salt || !key) return false;
  const keyBuf = Buffer.from(key, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

// Signed stateless session token (HMAC-SHA256)
function signSessionToken(user) {
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      name: user.name,
      gmail: user.gmail,
      nativeCountry: user.nativeCountry,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const map = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return map;
}

function requireAuth(req, res, next) {
  const cookies = parseCookies(req);
  const session = verifySessionToken(cookies.wayfarer_session);
  if (!session) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  req.user = session;
  next();
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Bounded sliding-window rate limiter
const authAttempts = new Map();
function checkRateLimit(req, res) {
  const ip = req.ip || 'local';
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (authAttempts.get(ip) || []).filter((t) => now - t < windowMs);
  if (recent.length >= 30) {
    res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
    return false;
  }
  recent.push(now);
  authAttempts.set(ip, recent);
  if (authAttempts.size > 10_000) authAttempts.clear();
  return true;
}

// Persistent SQLite + In-Memory TTL Cache (honors per-entry ttlMs)
const proxyCache = new Map();
function getCached(key) {
  const mem = proxyCache.get(key);
  if (mem && mem.expiresAt >= Date.now()) return mem.value;
  if (mem) proxyCache.delete(key);

  const row = db
    .prepare('SELECT payload_json, updated_at, expires_at FROM poi_cache WHERE cache_key = ?')
    .get(key);
  if (!row) return null;

  const expiresAt = row.expires_at ?? row.updated_at + 7 * 24 * 60 * 60 * 1000;
  if (Date.now() > expiresAt) {
    try {
      db.prepare('DELETE FROM poi_cache WHERE cache_key = ?').run(key);
    } catch {
      // ignore cleanup error
    }
    return null;
  }

  try {
    const parsed = JSON.parse(row.payload_json);
    proxyCache.set(key, { value: parsed, expiresAt: Math.min(expiresAt, Date.now() + 3600_000) });
    return parsed;
  } catch {
    return null;
  }
}
function setCached(key, value, ttlMs) {
  const safeTtl = Math.max(1000, Number(ttlMs) || 3600_000);
  const now = Date.now();
  const expiresAt = now + safeTtl;
  if (proxyCache.size > 5000) proxyCache.clear();
  proxyCache.set(key, { value, expiresAt });
  try {
    db.prepare(
      'INSERT OR REPLACE INTO poi_cache (cache_key, payload_json, updated_at, expires_at) VALUES (?, ?, ?, ?)'
    ).run(key, JSON.stringify(value), now, expiresAt);
  } catch {
    // ignore sqlite cache write error
  }
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

async function queryOverpassWithFallback(query) {
  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'WayfarerAtlas/1.0 (https://wayfarer-atlas.local)',
          Accept: 'application/json',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(9000),
      });
      if (r.ok) {
        return await r.json();
      }
    } catch {
      // try next mirror
    }
  }
  return null;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mode: 'sqlite-wal' });
});

const BETA_ACCESS_CODE = (process.env.BETA_ACCESS_CODE || '').trim();

function verifyBetaCode(provided) {
  if (!BETA_ACCESS_CODE) return true;
  const candidate = String(provided || '').trim();
  const expectedBuf = Buffer.from(BETA_ACCESS_CODE, 'utf8');
  const candidateBuf = Buffer.from(candidate, 'utf8');
  if (expectedBuf.length !== candidateBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

app.get('/api/auth/config', (_req, res) => {
  res.json({ inviteRequired: Boolean(BETA_ACCESS_CODE) });
});

app.get('/api/auth/me', (req, res) => {
  const cookies = parseCookies(req);
  const session = verifySessionToken(cookies.wayfarer_session);
  if (!session) return res.status(401).json({ user: null });
  res.json({
    user: {
      id: session.id,
      name: session.name,
      gmail: session.gmail,
      nativeCountry: session.nativeCountry,
    },
  });
});

function buildSessionCookie(token, maxAge = 604800) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `wayfarer_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

app.post('/api/auth/logout', (_req, res) => {
  res.setHeader('Set-Cookie', buildSessionCookie('', 0));
  res.json({ ok: true });
});

app.post('/api/auth/signup', (req, res) => {
  if (!checkRateLimit(req, res)) return;
  const name = String(req.body?.name || '').trim().slice(0, 100);
  const gmail = String(req.body?.gmail || '').trim().toLowerCase().slice(0, 120);
  const nativeCountry = String(req.body?.nativeCountry || '').trim().slice(0, 80);
  const password = String(req.body?.password || '');
  const accessCode = String(req.body?.accessCode || '');

  if (!verifyBetaCode(accessCode)) {
    return res.status(403).json({ error: 'Invalid or missing Private Access Code.' });
  }

  if (!name || !gmail || !nativeCountry || !password) {
    return res.status(400).json({ error: 'Name, Gmail, Native Country, and Password are all required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gmail)) {
    return res.status(400).json({ error: 'Please enter a valid Gmail address.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE gmail = ?').get(gmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this Gmail already exists. Please log in.' });
  }

  const newUser = {
    id: crypto.randomUUID(),
    name,
    gmail,
    nativeCountry,
    createdAt: new Date().toISOString(),
  };

  db.prepare(
    'INSERT INTO users (id, name, gmail, native_country, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(newUser.id, newUser.name, newUser.gmail, newUser.nativeCountry, hashPassword(password), newUser.createdAt);

  const token = signSessionToken(newUser);
  res.setHeader('Set-Cookie', buildSessionCookie(token));
  return res.status(201).json({ user: newUser });
});

app.post('/api/auth/login', (req, res) => {
  if (!checkRateLimit(req, res)) return;
  const gmail = String(req.body?.gmail || '').trim().toLowerCase().slice(0, 120);
  const password = String(req.body?.password || '');
  const accessCode = String(req.body?.accessCode || '');

  if (!verifyBetaCode(accessCode)) {
    return res.status(403).json({ error: 'Invalid or missing Private Access Code.' });
  }

  if (!gmail || !password) {
    return res.status(400).json({ error: 'Gmail and Password are required.' });
  }

  const found = db
    .prepare('SELECT id, name, gmail, native_country, password_hash, created_at FROM users WHERE gmail = ?')
    .get(gmail);

  if (!found || !verifyPassword(password, found.password_hash)) {
    return res.status(401).json({ error: 'Invalid Gmail or Password.' });
  }

  const user = {
    id: found.id,
    name: found.name,
    gmail: found.gmail,
    nativeCountry: found.native_country,
    createdAt: found.created_at,
  };

  const token = signSessionToken(user);
  res.setHeader('Set-Cookie', buildSessionCookie(token));
  return res.json({ user });
});

app.get('/api/trips', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT id, gmail, title, country_name, payload_json, created_at FROM saved_trips WHERE gmail = ? ORDER BY created_at DESC')
    .all(req.user.gmail);

  const trips = rows.map((t) => {
    let parsed = {};
    try {
      parsed = JSON.parse(t.payload_json || '{}');
    } catch {
      parsed = {};
    }
    return {
      id: t.id,
      gmail: t.gmail,
      title: t.title,
      countryName: t.country_name,
      payload: parsed,
      createdAt: t.created_at,
    };
  });
  res.json({ trips });
});

app.post('/api/trips', requireAuth, (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 140);
  const countryName = String(req.body?.countryName || '').trim().slice(0, 80);
  const payload = req.body?.payload;
  if (!title || !payload || typeof payload !== 'object') {
    return res.status(400).json({ error: 'title and valid payload are required.' });
  }
  const newTrip = {
    id: crypto.randomUUID(),
    gmail: req.user.gmail,
    title,
    countryName,
    payload,
    createdAt: new Date().toISOString(),
  };

  db.prepare(
    'INSERT INTO saved_trips (id, gmail, title, country_name, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(newTrip.id, newTrip.gmail, newTrip.title, newTrip.countryName, JSON.stringify(payload), newTrip.createdAt);

  res.status(201).json({ trip: newTrip });
});

app.delete('/api/trips/:id', requireAuth, (req, res) => {
  const info = db
    .prepare('DELETE FROM saved_trips WHERE id = ? AND gmail = ?')
    .run(req.params.id, req.user.gmail);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Trip not found.' });
  }
  db.prepare('DELETE FROM trip_votes WHERE trip_id = ?').run(req.params.id);
  db.prepare('DELETE FROM trip_voter_log WHERE trip_id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Public read-only shared trip view + friend voting
app.get('/api/trips/share/:id', (req, res) => {
  const row = db
    .prepare('SELECT id, title, country_name, payload_json, created_at FROM saved_trips WHERE id = ?')
    .get(req.params.id);
  if (!row) {
    return res.status(404).json({ error: 'Shared trip not found.' });
  }
  let payload = {};
  try {
    payload = JSON.parse(row.payload_json || '{}');
  } catch {
    payload = {};
  }
  const voteRows = db
    .prepare('SELECT stop_id, up_votes, down_votes FROM trip_votes WHERE trip_id = ?')
    .all(row.id);
  const votes = {};
  for (const v of voteRows) {
    votes[v.stop_id] = { up: v.up_votes, down: v.down_votes };
  }
  res.json({
    trip: {
      id: row.id,
      title: row.title,
      countryName: row.country_name,
      payload,
      createdAt: row.created_at,
    },
    votes,
  });
});

function signVoterId(voterId) {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(`voter:${voterId}`).digest('base64url');
  return `${voterId}.${sig}`;
}

function verifyVoterToken(token) {
  if (!token || !token.includes('.')) return null;
  const [voterId, sig] = token.split('.');
  if (!voterId || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(`voter:${voterId}`).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return voterId;
}

app.post('/api/trips/share/:id/vote', (req, res) => {
  if (!checkRateLimit(req, res)) return;
  const tripId = String(req.params.id || '');
  const stopId = String(req.body?.stopId || '').trim().slice(0, 120);
  const direction = req.body?.direction === 'down' ? 'down' : req.body?.direction === 'up' ? 'up' : null;
  if (!stopId || !direction) {
    return res.status(400).json({ error: 'stopId and direction (up|down) are required.' });
  }
  const exists = db.prepare('SELECT id FROM saved_trips WHERE id = ?').get(tripId);
  if (!exists) {
    return res.status(404).json({ error: 'Shared trip not found.' });
  }

  const cookies = parseCookies(req);
  const session = verifySessionToken(cookies.wayfarer_session);
  const verifiedAnon = verifyVoterToken(cookies.wayfarer_voter);
  let voterId = session?.id ? `user:${session.id}` : verifiedAnon ? `anon:${verifiedAnon}` : null;
  if (!voterId) {
    const anonId = crypto.randomUUID();
    voterId = `anon:${anonId}`;
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `wayfarer_voter=${encodeURIComponent(signVoterId(anonId))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`
    );
  }

  const existingVote = db
    .prepare('SELECT direction FROM trip_voter_log WHERE trip_id = ? AND stop_id = ? AND voter_id = ?')
    .get(tripId, stopId, voterId);

  if (existingVote?.direction === direction) {
    const current = db
      .prepare('SELECT up_votes, down_votes FROM trip_votes WHERE trip_id = ? AND stop_id = ?')
      .get(tripId, stopId);
    return res.json({
      stopId,
      up: current?.up_votes || 0,
      down: current?.down_votes || 0,
      userVote: direction,
      duplicate: true,
    });
  }

  if (!existingVote) {
    db.prepare(
      'INSERT INTO trip_voter_log (trip_id, stop_id, voter_id, direction) VALUES (?, ?, ?, ?)'
    ).run(tripId, stopId, voterId, direction);
    db.prepare(
      `INSERT INTO trip_votes (trip_id, stop_id, up_votes, down_votes)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(trip_id, stop_id) DO UPDATE SET
         up_votes = up_votes + excluded.up_votes,
         down_votes = down_votes + excluded.down_votes`
    ).run(tripId, stopId, direction === 'up' ? 1 : 0, direction === 'down' ? 1 : 0);
  } else {
    db.prepare(
      'UPDATE trip_voter_log SET direction = ? WHERE trip_id = ? AND stop_id = ? AND voter_id = ?'
    ).run(direction, tripId, stopId, voterId);
    db.prepare(
      `UPDATE trip_votes
       SET up_votes = MAX(0, up_votes + ?),
           down_votes = MAX(0, down_votes + ?)
       WHERE trip_id = ? AND stop_id = ?`
    ).run(direction === 'up' ? 1 : -1, direction === 'down' ? 1 : -1, tripId, stopId);
  }

  const updated = db
    .prepare('SELECT up_votes, down_votes FROM trip_votes WHERE trip_id = ? AND stop_id = ?')
    .get(tripId, stopId);
  res.json({ stopId, up: updated?.up_votes || 0, down: updated?.down_votes || 0, userVote: direction });
});

// On-demand safe CSV export for users (formula-injection protected)
function escapeCsvCell(val) {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

app.get('/api/export/excel', requireAuth, (req, res) => {
  const trips = db
    .prepare('SELECT id, gmail, title, country_name, created_at FROM saved_trips WHERE gmail = ?')
    .all(req.user.gmail);
  const header = ['id', 'gmail', 'title', 'country_name', 'created_at'].join(',');
  const rows = trips.map((t) =>
    [t.id, t.gmail, t.title, t.country_name, t.created_at].map(escapeCsvCell).join(',')
  );
  const csv = [header, ...rows].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="wayfarer-trips.csv"');
  res.send(csv);
});

// Lock down proxy, AI, and live endpoints when BETA_ACCESS_CODE is active
app.use(['/api/proxy', '/api/ai', '/api/live'], (req, res, next) => {
  if (!BETA_ACCESS_CODE) return next();
  return requireAuth(req, res, next);
});

// Cached Proxy: Country Geocoding (Nominatim)
app.get('/api/proxy/geocode', async (req, res) => {
  const q = String(req.query?.country || '').trim().slice(0, 80);
  if (!q) return res.status(400).json({ error: 'country is required' });
  const cacheKey = `geo-en:${q.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/search?country=${encodeURIComponent(q)}&format=json&limit=1&accept-language=en`,
      { headers: { 'User-Agent': 'WayfarerAtlas/1.0', 'Accept-Language': 'en' } }
    );
    const data = await r.json();
    setCached(cacheKey, data, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(data);
  } catch {
    res.json([]);
  }
});

// Cached Proxy: Free Live FX Rates (Frankfurter / ECB Open Data)
app.get('/api/proxy/fx', async (_req, res) => {
  const cacheKey = 'fx:USD';
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=43200');
    return res.json(cached);
  }
  try {
    const r = await fetch('https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,INR,JPY', {
      headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return res.json({ live: false, rates: null });
    const data = await r.json();
    const payload = { live: true, date: data.date, rates: data.rates };
    setCached(cacheKey, payload, 12 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=43200');
    return res.json(payload);
  } catch {
    return res.json({ live: false, rates: null });
  }
});

// Cached Proxy: International Country Essentials (GitHub open-source mledoze/countries)
let mledozeCountriesCache = null;
app.get('/api/proxy/country-info', async (req, res) => {
  const country = String(req.query?.country || '').trim().slice(0, 80);
  if (!country) return res.status(400).json({ error: 'country is required' });
  const cacheKey = `mledoze-country:${country.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }
  try {
    if (!mledozeCountriesCache) {
      const r = await fetch('https://raw.githubusercontent.com/mledoze/countries/master/countries.json', {
        headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
        signal: AbortSignal.timeout(7000),
      });
      if (r.ok) {
        mledozeCountriesCache = await r.json();
      }
    }
    const list = Array.isArray(mledozeCountriesCache) ? mledozeCountriesCache : [];
    const needle = country.toLowerCase();
    const item =
      list.find((c) => c?.name?.common?.toLowerCase() === needle || c?.name?.official?.toLowerCase() === needle) ||
      list.find((c) => c?.name?.common?.toLowerCase().includes(needle));
    if (!item) return res.json({ found: false });

    const currencies = item.currencies
      ? Object.entries(item.currencies).map(([code, v]) => `${code} (${v?.symbol || code})`)
      : [];
    const languages = item.languages ? Object.values(item.languages).slice(0, 3) : [];
    const callingCode = item.idd?.root ? `${item.idd.root}${(item.idd.suffixes || [])[0] || ''}` : '';
    const leftHandCountries = new Set(['IN', 'JP', 'GB', 'AU', 'TH', 'SG', 'MY', 'ID', 'NZ', 'ZA', 'KE', 'LK', 'NP', 'BD', 'PK']);
    const payload = {
      found: true,
      currencies,
      languages,
      callingCode,
      drivingSide: leftHandCountries.has(item.cca2) ? 'left' : 'right',
      timezone: item.region ? `${item.subregion || item.region}` : '',
    };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(payload);
  } catch {
    return res.json({ found: false });
  }
});

// Cached Proxy: In-App Street View Imagery (KartaView Street + Wikimedia Commons Geosearch)
app.get('/api/proxy/street-view', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng required' });
  }

  const cacheKey = `street-view-v1:${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  const photos = [];
  const [kvRes, wmRes] = await Promise.allSettled([
    fetch(`https://api.kartaview.org/2.0/photo/?lat=${lat}&lng=${lng}&radius=500`, {
      headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
      signal: AbortSignal.timeout(6000),
    }),
    fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=1500&ggsnamespace=6&ggslimit=10&prop=imageinfo&iiprop=url|mime&iiurlwidth=1000&format=json`,
      {
        headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
        signal: AbortSignal.timeout(6000),
      }
    ),
  ]);

  if (kvRes.status === 'fulfilled' && kvRes.value.ok) {
    try {
      const kvData = await kvRes.value.json();
      const items = Array.isArray(kvData?.result?.data) ? kvData.result.data : [];
      for (const item of items.slice(0, 12)) {
        const url = item.imageLthUrl || item.imageProcUrl;
        const thumbUrl = item.imageThUrl || url;
        if (!url) continue;
        photos.push({
          id: `kv-${item.id}`,
          url,
          thumbUrl,
          source: 'KartaView Street',
          heading: item.heading ? Math.round(Number(item.heading)) : undefined,
          shotDate: item.shotDate ? String(item.shotDate).slice(0, 10) : undefined,
          title: item.name ? 'Street-Level View' : undefined,
        });
      }
    } catch {
      // ignore kartaview parse error
    }
  }

  if (wmRes.status === 'fulfilled' && wmRes.value.ok) {
    try {
      const wmData = await wmRes.value.json();
      const pages = wmData?.query?.pages ? Object.values(wmData.query.pages) : [];
      for (const p of pages) {
        const info = p?.imageinfo?.[0];
        const url = info?.thumburl || info?.url;
        const title = String(p?.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '');
        if (!url || !/image\/(jpeg|jpg|png|webp)/i.test(info?.mime || '')) continue;
        if (/(logo|icon|flag|coat_of_arms|map|founder|portrait|tikki)/i.test(title)) continue;
        photos.push({
          id: `wm-${p.pageid}`,
          url,
          thumbUrl: url,
          source: 'Wikimedia Geo',
          title,
        });
      }
    } catch {
      // ignore wikimedia parse error
    }
  }

  const payload = { photos };
  if (photos.length > 0) {
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
  return res.json(payload);
});

// Cached Proxy: Forward Geocode Any City / Starting Place (Photon)
app.get('/api/proxy/geocode-place', async (req, res) => {
  const q = String(req.query?.q || '').trim().slice(0, 100);
  if (!q) return res.status(400).json({ error: 'q is required' });
  const cacheKey = `geo-place:${q.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }
  try {
    const r = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1`,
      { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(5000) }
    );
    const data = await r.json();
    const feat = data?.features?.[0];
    const coords = feat?.geometry?.coordinates;
    if (!feat || !Array.isArray(coords) || coords.length < 2) {
      return res.json({ found: false });
    }
    const payload = {
      found: true,
      label: feat.properties?.city || feat.properties?.name || q,
      country: feat.properties?.country || '',
      lat: coords[1],
      lng: coords[0],
    };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(payload);
  } catch {
    return res.json({ found: false });
  }
});

// Cached Proxy: Reverse Geocode Live GPS Location
app.get('/api/proxy/reverse-geocode', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng required' });
  }
  const cacheKey = `revgeo:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
      { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(6000) }
    );
    const data = await r.json();
    const addr = data?.address || {};
    const label = addr.city || addr.town || addr.state_district || addr.county || addr.state || 'Current Location';
    const payload = { label, country: addr.country || '' };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    return res.json(payload);
  } catch {
    return res.json({ label: 'Current Location', country: '' });
  }
});

// Cached Proxy: Same-Day Picnic Spots within ~55km of Live Location
app.get('/api/proxy/discover-picnic', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng required' });
  }
  const cacheKey = `overpass-picnic-v12:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  try {
    const metroQuery = `[out:json][timeout:6];(
      node["station"="subway"](around:15000,${lat},${lng});
      node["railway"~"station|subway_entrance"](around:15000,${lat},${lng});
    );out body 15;`;

    const picnicQuery = `[out:json][timeout:12];(
      nwr["tourism"~"theme_park|zoo|aquarium|attraction|viewpoint|picnic_site|museum|gallery"](around:45000,${lat},${lng});
      nwr["leisure"~"water_park|amusement_arcade|bowling_alley|trampoline_park|ice_rink|nature_reserve|park|garden"](around:45000,${lat},${lng});
      nwr["historic"~"fort|castle|monument|ruins|memorial"](around:45000,${lat},${lng});
      nwr["natural"~"waterfall|lake|peak|beach"](around:45000,${lat},${lng});
      nwr["amenity"~"cinema|arts_centre|marketplace"](around:30000,${lat},${lng});
      nwr["shop"="mall"](around:30000,${lat},${lng});
    );out center 180;`;

    const foodQuery = `[out:json][timeout:8];(
      nwr["amenity"~"restaurant|cafe|fast_food"](around:15000,${lat},${lng});
    );out center 50;`;

    const [metroData, picnicData, foodData] = await Promise.all([
      queryOverpassWithFallback(metroQuery),
      queryOverpassWithFallback(picnicQuery),
      queryOverpassWithFallback(foodQuery),
    ]);

    const calcDistKm = (lat1, lng1, lat2, lng2) => {
      const R = 6371;
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLng = ((lng2 - lng1) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    const metroElements = (metroData?.elements || []).filter(
      (el) => el.tags?.name && typeof el.lat === 'number' && typeof el.lon === 'number'
    );
    const metroCandidates = metroElements.map((el) => {
      const name = el.tags['name:en'] || el.tags.name;
      const isSubway = el.tags.station === 'subway' || el.tags.railway === 'subway_entrance' || /metro/i.test(name);
      return {
        name: /metro|station/i.test(name) ? name : `${name} Metro Station`,
        lat: el.lat,
        lng: el.lon,
        line: el.tags.line || el.tags.network || (isSubway ? 'Metro Line' : 'Local Rail / Metro'),
        isSubway,
        distKm: calcDistKm(lat, lng, el.lat, el.lon),
      };
    });
    metroCandidates.sort((a, b) => {
      if (a.isSubway !== b.isSubway) return a.isSubway ? -1 : 1;
      return a.distKm - b.distKm;
    });

    if (metroCandidates.length === 0) {
      try {
        const pRes = await fetch(
          `https://photon.komoot.io/api/?q=metro+station&osm_tag=railway:station&lat=${lat}&lon=${lng}&limit=10`,
          {
            headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
            signal: AbortSignal.timeout(5000),
          }
        );
        if (pRes.ok) {
          const pData = await pRes.json();
          for (const f of pData?.features || []) {
            const name = f?.properties?.name;
            const coords = f?.geometry?.coordinates;
            if (!name || !Array.isArray(coords) || coords.length < 2) continue;
            const dKm = calcDistKm(lat, lng, coords[1], coords[0]);
            if (dKm <= 25) {
              metroCandidates.push({
                name: /metro|station/i.test(name) ? name : `${name} Metro Station`,
                lat: coords[1],
                lng: coords[0],
                line: /metro/i.test(name) ? 'Metro Line' : 'Local Rail / Metro',
                isSubway: /metro/i.test(name),
                distKm: dKm,
              });
            }
          }
          metroCandidates.sort((a, b) => {
            if (a.isSubway !== b.isSubway) return a.isSubway ? -1 : 1;
            return a.distKm - b.distKm;
          });
        }
      } catch {
        // ignore photon fallback error
      }
    }

    const nearestMetro = metroCandidates[0]
      ? {
          name: metroCandidates[0].name,
          lat: metroCandidates[0].lat,
          lng: metroCandidates[0].lng,
          line: metroCandidates[0].line,
        }
      : null;

    const elements = (picnicData?.elements || []).filter((el) => {
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      return el.tags?.name && typeof elLat === 'number' && typeof elLon === 'number';
    });
    const foodElements = (foodData?.elements || []).filter((el) => {
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      return el.tags?.name && typeof elLat === 'number' && typeof elLon === 'number';
    });
    const places = [];
    const restaurants = [];
    const seenPlaceNames = new Set();
    const seenRestNames = new Set();
    const boringNameRe = /\b(security|office|block|sector|tower|society|apartments?|residency|enclave|colony|phase|plot|parking|atm|bank|hospital|clinic|medical|blood\s*bank|pharmacy|dispensary|gate|entrance|exit|slide|swing|toilet|washroom|restroom|grave|cemetery|crematorium|end\s*point|endpoint|bus\s*stop|stand|petrol|pump|school|college|coaching)\b/i;
    const genericSingleWordRe = /^(park|garden|lake|pond|temple|mosque|church|museum|waterfall|fort|mall|statue|monument|viewpoint|picnic|park\s*\d+|park\s*[a-z])$/i;
    const funScore = (el, name) => {
      const tag = `${el.tags?.tourism || ''} ${el.tags?.leisure || ''} ${el.tags?.historic || ''} ${el.tags?.natural || ''} ${el.tags?.amenity || ''} ${el.tags?.shop || ''}`.toLowerCase();
      let score = 1;
      if (/water_park|theme_park|zoo|aquarium|amusement_arcade|bowling_alley|trampoline_park|ice_rink/.test(tag)) score += 10;
      else if (/attraction|viewpoint|waterfall|fort|castle|cinema|mall|arts_centre/.test(tag)) score += 7;
      else if (/museum|gallery|nature_reserve|picnic_site|lake|peak|beach|monument/.test(tag)) score += 4;
      if (name.split(/\s+/).length >= 2) score += 2;
      return score;
    };

    const sortedPlaceElements = [...elements]
      .filter((el) => {
        const n = (el.tags['name:en'] || el.tags.name || '').trim();
        return n.length > 3 && !boringNameRe.test(n) && !genericSingleWordRe.test(n);
      })
      .sort((a, b) => funScore(b, b.tags['name:en'] || b.tags.name) - funScore(a, a.tags['name:en'] || a.tags.name));

    for (const el of sortedPlaceElements) {
      const name = (el.tags['name:en'] || el.tags.name).trim();
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (places.length < 40 && !seenPlaceNames.has(name.toLowerCase())) {
        seenPlaceNames.add(name.toLowerCase());
        places.push({
          name,
          lat: elLat,
          lng: elLon,
          tag: el.tags.leisure || el.tags.tourism || el.tags.historic || el.tags.natural || el.tags.amenity || el.tags.shop || 'picnic',
        });
      }
    }
    for (const el of foodElements) {
      const name = (el.tags['name:en'] || el.tags.name).trim();
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (restaurants.length < 30 && !seenRestNames.has(name.toLowerCase())) {
        seenRestNames.add(name.toLowerCase());
        restaurants.push({ name, lat: elLat, lng: elLon, cuisine: el.tags.cuisine || 'Local Cafe / Food' });
      }
    }

    if (places.length < 3) {
      const photonCategories = [
        { q: 'park', tag: 'park' },
        { q: 'garden', tag: 'garden' },
        { q: 'fort', tag: 'fort' },
        { q: 'museum', tag: 'museum' },
        { q: 'lake', tag: 'nature_reserve' },
      ];
      const seenNames = new Set(places.map((p) => p.name.toLowerCase()));
      await Promise.all(
        photonCategories.map(async ({ q, tag }) => {
          try {
            const pRes = await fetch(
              `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${lat}&lon=${lng}&limit=5`,
              { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(4500) }
            );
            if (!pRes.ok) return;
            const pData = await pRes.json();
            for (const f of pData?.features || []) {
              const name = String(f?.properties?.name || '').trim();
              const osmVal = String(f?.properties?.osm_value || '').toLowerCase();
              const coords = f?.geometry?.coordinates;
              if (!name || !Array.isArray(coords) || coords.length < 2) continue;
              if (
                name.length <= 3 ||
                boringNameRe.test(name) ||
                genericSingleWordRe.test(name) ||
                /hospital|clinic|pharmacy|doctors|dentist|bank|atm|fuel|parking|school|college/.test(osmVal)
              ) {
                continue;
              }
              const dKm = calcDistKm(lat, lng, coords[1], coords[0]);
              if (dKm <= 45 && !seenNames.has(name.toLowerCase()) && places.length < 20) {
                seenNames.add(name.toLowerCase());
                places.push({ name, lat: coords[1], lng: coords[0], tag });
              }
            }
          } catch {
            // ignore photon place fallback error
          }
        })
      );
    }

    if (restaurants.length < 4) {
      try {
        const rRes = await fetch(
          `https://photon.komoot.io/api/?q=restaurant&lat=${lat}&lon=${lng}&limit=10`,
          { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(4500) }
        );
        if (rRes.ok) {
          const rData = await rRes.json();
          const seenR = new Set(restaurants.map((r) => r.name.toLowerCase()));
          for (const f of rData?.features || []) {
            const name = f?.properties?.name;
            const coords = f?.geometry?.coordinates;
            if (!name || !Array.isArray(coords) || coords.length < 2) continue;
            const dKm = calcDistKm(lat, lng, coords[1], coords[0]);
            if (dKm <= 30 && !seenR.has(name.toLowerCase()) && restaurants.length < 14) {
              seenR.add(name.toLowerCase());
              restaurants.push({
                name,
                lat: coords[1],
                lng: coords[0],
                cuisine: f?.properties?.osm_value || 'Local Cafe / Food',
              });
            }
          }
        }
      } catch {
        // ignore photon restaurant fallback error
      }
    }

    const payload = { places, restaurants, nearestMetro };
    if (places.length > 0 || nearestMetro) {
      setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
    return res.json(payload);
  } catch {
    return res.json({ places: [], restaurants: [], nearestMetro: null });
  }
});

// Cached Proxy: OSRM Street Routing
app.get('/api/proxy/route', async (req, res) => {
  const profile = req.query?.profile === 'foot' ? 'foot' : 'driving';
  const coords = String(req.query?.coords || '').trim();
  if (!/^-?\d+(\.\d+)?,-?\d+(\.\d+)?(;-?\d+(\.\d+)?,-?\d+(\.\d+)?)+$/.test(coords)) {
    return res.status(400).json({ error: 'invalid coords' });
  }
  const cacheKey = `osrm:${profile}:${coords}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }
  try {
    const r = await fetch(
      `https://router.project-osrm.org/route/v1/${profile}/${coords}?overview=full&geometries=geojson`,
      { signal: AbortSignal.timeout(7000) }
    );
    const data = await r.json();
    setCached(cacheKey, data, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(data);
  } catch {
    res.json({ routes: [] });
  }
});

// Cached Proxy: Real-world Cities in Any Country via OpenStreetMap Overpass API
app.get('/api/proxy/discover-country', async (req, res) => {
  const country = String(req.query?.country || '').trim().slice(0, 80);
  if (!country) return res.status(400).json({ error: 'country is required' });

  const cacheKey = `overpass-country:${country.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  try {
    const query = `[out:json][timeout:7];area["name:en"="${country.replace(/"/g, '')}"]["admin_level"="2"]->.a;(node["place"="city"](area.a););out body 12;`;
    const data = await queryOverpassWithFallback(query);
    if (!data) return res.json({ cities: [] });
    const cities = (data?.elements || [])
      .filter((el) => el.tags?.name && typeof el.lat === 'number' && typeof el.lon === 'number')
      .slice(0, 10)
      .map((el) => ({
        name: el.tags['name:en'] || el.tags.name,
        lat: el.lat,
        lng: el.lon,
      }));
    const payload = { cities };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(payload);
  } catch {
    res.json({ cities: [] });
  }
});

// Cached Proxy: States / Regions in Any Country via Overpass API
app.get('/api/proxy/discover-states', async (req, res) => {
  const country = String(req.query?.country || '').trim().slice(0, 80);
  if (!country) return res.status(400).json({ error: 'country is required' });

  const cacheKey = `overpass-states:${country.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  try {
    const clean = country.replace(/"/g, '');
    const query = `[out:json][timeout:8];area["name:en"="${clean}"]["admin_level"="2"]->.a;(relation["boundary"="administrative"]["admin_level"="4"](area.a););out tags center 50;`;
    const data = await queryOverpassWithFallback(query);
    if (!data) return res.json({ states: [] });
    const seen = new Set();
    const states = [];
    for (const el of data?.elements || []) {
      const name = el.tags?.['name:en'] || el.tags?.name;
      const lat = el.center?.lat;
      const lng = el.center?.lon;
      if (!name || typeof lat !== 'number' || typeof lng !== 'number') continue;
      if (seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      states.push({ stateName: name, lat, lng });
    }
    states.sort((a, b) => a.stateName.localeCompare(b.stateName));
    const payload = { states };
    if (states.length > 0) {
      setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
    return res.json(payload);
  } catch {
    return res.json({ states: [] });
  }
});

// Cached Proxy: Real-world Places, Hotels, Restaurants & Train/Airport Hub in Any City via Overpass API
app.get('/api/proxy/discover-city', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng are required' });
  }

  const cacheKey = `overpass-city-v6:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  try {
    const placesQuery = `[out:json][timeout:10];(
      nwr["tourism"~"attraction|museum|gallery|viewpoint|theme_park|zoo"](around:15000,${lat},${lng});
      nwr["historic"~"monument|castle|ruins|memorial|fort"](around:15000,${lat},${lng});
      nwr["leisure"~"water_park|park|garden|nature_reserve"](around:15000,${lat},${lng});
      nwr["shop"="mall"](around:12000,${lat},${lng});
    );out center 120;`;

    const amenitiesQuery = `[out:json][timeout:8];(
      nwr["tourism"~"hotel|hostel|guest_house"](around:8000,${lat},${lng});
      nwr["amenity"~"restaurant|cafe"](around:8000,${lat},${lng});
      node["railway"="station"](around:10000,${lat},${lng});
      node["aeroway"="aerodrome"](around:25000,${lat},${lng});
    );out center 70;`;

    const [placesData, amenitiesData] = await Promise.all([
      queryOverpassWithFallback(placesQuery),
      queryOverpassWithFallback(amenitiesQuery),
    ]);
    if (!placesData && !amenitiesData) return res.json({ places: [], hotels: [], restaurants: [], hub: null });
    const extractValid = (data) =>
      (data?.elements || []).filter((el) => {
        const elLat = el.lat ?? el.center?.lat;
        const elLon = el.lon ?? el.center?.lon;
        return el.tags?.name && typeof elLat === 'number' && typeof elLon === 'number';
      });

    const places = [];
    const hotels = [];
    const restaurants = [];
    const seenNames = new Set();
    let hub = null;

    for (const el of extractValid(placesData)) {
      const name = (el.tags['name:en'] || el.tags.name).trim();
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      const key = name.toLowerCase();
      if (
        name.length > 3 &&
        !/\b(security|office|block|sector|tower|society|apartments?|residency|enclave|colony|phase|plot|parking|atm|bank|hospital|clinic|medical|blood\s*bank|pharmacy|dispensary|gate|entrance|exit|slide|swing|toilet|washroom|restroom|grave|cemetery|crematorium|end\s*point|endpoint|bus\s*stop|stand|petrol|pump|school|college|coaching)\b/i.test(name) &&
        places.length < 40 &&
        !seenNames.has(`p:${key}`)
      ) {
        seenNames.add(`p:${key}`);
        places.push({
          name,
          lat: elLat,
          lng: elLon,
          tag: el.tags.tourism || el.tags.historic || el.tags.leisure || 'culture',
        });
      }
    }

    for (const el of extractValid(amenitiesData)) {
      const name = (el.tags['name:en'] || el.tags.name).trim();
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      const key = name.toLowerCase();
      if (el.tags.tourism && /hotel|hostel|guest_house/.test(el.tags.tourism)) {
        if (hotels.length < 10 && !seenNames.has(`h:${key}`)) {
          seenNames.add(`h:${key}`);
          hotels.push({ name, lat: elLat, lng: elLon, kind: el.tags.tourism });
        }
      } else if (el.tags.amenity && /restaurant|cafe/.test(el.tags.amenity)) {
        if (restaurants.length < 25 && !seenNames.has(`r:${key}`)) {
          seenNames.add(`r:${key}`);
          restaurants.push({ name, lat: elLat, lng: elLon, cuisine: el.tags.cuisine || 'Local Dining' });
        }
      } else if (el.tags.railway === 'station' || el.tags.aeroway === 'aerodrome') {
        if (!hub) hub = { name, lat: elLat, lng: elLon, kind: el.tags.aeroway ? 'airport' : 'train' };
      }
    }

    const payload = { places, hotels, restaurants, hub };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(payload);
  } catch {
    res.json({ places: [], hotels: [], restaurants: [], hub: null });
  }
});

// Cached Photo Resolver Proxy (prevents browser-side Wikimedia 429s via 7-day SQLite cache)
app.get('/api/proxy/photo', async (req, res) => {
  const raw = String(req.query?.q || '').trim().slice(0, 120);
  if (!raw) return res.json({ url: null });
  const cacheKey = `photo:${raw.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached !== null) {
    res.setHeader('Cache-Control', 'public, max-age=604800');
    return res.json(cached);
  }

  const isValid = (u) =>
    Boolean(u) &&
    !/(\.svg|logo|icon|flag|coat_of_arms|stemma|crest|seal|emblem|map_of|blank_map|locator|tallest|chart|diagram|graph)/i.test(u);

  const tryWiki = async (query) => {
    try {
      const r = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=700&format=json`,
        { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(4500) }
      );
      if (!r.ok) return null;
      const d = await r.json();
      const pages = Object.values(d?.query?.pages || {});
      for (const p of pages) {
        const src = p?.thumbnail?.source;
        if (isValid(src)) return src;
      }
      return null;
    } catch {
      return null;
    }
  };

  let url = await tryWiki(raw);
  if (!url) {
    const words = raw.split(/\s+/);
    if (words.length > 2) {
      url = await tryWiki(`${words[0]} ${words[words.length - 1]}`);
    }
  }
  const payload = { url: url || null };
  setCached(cacheKey, payload, url ? 7 * 24 * 60 * 60 * 1000 : 3600_000);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.json(payload);
});

function extractJsonObject(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  return JSON.parse(cleaned || '{}');
}

// LLM Intent Extractor (Gemini / Groq / Local Ollama) with graceful fallback
app.post('/api/ai/plan', async (req, res) => {
  if (!checkRateLimit(req, res)) return;
  const prompt = String(req.body?.prompt || '').trim().slice(0, 500);
  if (!prompt) return res.status(400).json({ error: 'prompt is required' });

  const systemPrompt =
    'Extract travel intent as strict JSON with optional keys: country (string), days (number), budget (number), currency (USD|EUR|GBP|INR|JPY), interests (array of culture|nature|food|adventure|beaches|art|nightlife|hidden), routeMode (balanced|budget|time), visitorType (native|foreigner). Return only valid JSON.';

  // 1. Optional Google Gemini API (Free tier via https://aistudio.google.com)
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nRequest: ${prompt}` }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
          }),
          signal: AbortSignal.timeout(6000),
        }
      );
      if (r.ok) {
        const data = await r.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        return res.json({ llm: true, provider: 'gemini', intent: extractJsonObject(text) });
      }
    } catch {
      // fall through
    }
  }

  // 2. Optional Groq API (Free tier via https://console.groq.com)
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    try {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (r.ok) {
        const data = await r.json();
        const text = data?.choices?.[0]?.message?.content || '{}';
        return res.json({ llm: true, provider: 'groq', intent: extractJsonObject(text) });
      }
    } catch {
      // fall through
    }
  }

  // 3. Optional Local Ollama LLM
  try {
    const r = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OLLAMA_MODEL || 'llama3.2',
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(3500),
    });
    if (!r.ok) return res.json({ llm: false });
    const data = await r.json();
    const parsed = extractJsonObject(data?.message?.content || '{}');
    return res.json({ llm: true, provider: 'ollama', intent: parsed });
  } catch {
    return res.json({ llm: false });
  }
});

// Live Hotel Rates via Amadeus Self-Service API (OAuth2 + Hotel List/Offers)
let amadeusTokenCache = { token: '', expiresAt: 0 };
async function getAmadeusToken() {
  const id = process.env.AMADEUS_CLIENT_ID;
  const secret = process.env.AMADEUS_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (amadeusTokenCache.token && amadeusTokenCache.expiresAt > Date.now() + 30_000) {
    return amadeusTokenCache.token;
  }
  const host = process.env.AMADEUS_ENV === 'production' ? 'api.amadeus.com' : 'test.api.amadeus.com';
  const r = await fetch(`https://${host}/v1/security/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=client_credentials&client_id=${encodeURIComponent(id)}&client_secret=${encodeURIComponent(secret)}`,
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) return null;
  const data = await r.json();
  amadeusTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in || 1700) * 1000),
  };
  return amadeusTokenCache.token;
}

app.get('/api/live/hotels', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng are required' });
  }

  const cacheKey = `amadeus-hotels:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const token = await getAmadeusToken();
    if (!token) return res.json({ live: false, hotels: [] });

    const host = process.env.AMADEUS_ENV === 'production' ? 'api.amadeus.com' : 'test.api.amadeus.com';
    const listRes = await fetch(
      `https://${host}/v1/reference-data/locations/hotels/by-geocode?latitude=${lat}&longitude=${lng}&radius=5&radiusUnit=KM`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000) }
    );
    const listData = await listRes.json();
    const hotelIds = (listData?.data || []).slice(0, 6).map((h) => h.hotelId).filter(Boolean);
    if (hotelIds.length === 0) return res.json({ live: false, hotels: [] });

    const offersRes = await fetch(
      `https://${host}/v3/shopping/hotel-offers?hotelIds=${hotelIds.join(',')}&adults=1`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(7000) }
    );
    const offersData = await offersRes.json();
    const liveHotels = (offersData?.data || []).slice(0, 4).map((item, idx) => {
      const priceTotal = Number(item?.offers?.[0]?.price?.total || 120);
      return {
        id: `amadeus-${item.hotel?.hotelId || idx}`,
        name: item.hotel?.name || 'City Hotel',
        rating: 4.6,
        pricePerNightUsd: Math.round(priceTotal),
        budgetTier: priceTotal < 75 ? 1 : priceTotal < 150 ? 2 : priceTotal < 280 ? 3 : 4,
        area: 'Live Amadeus Offer',
        amenities: ['Live Rate', item?.offers?.[0]?.room?.typeEstimated?.category || 'Standard Room'],
        lat: Number(item.hotel?.latitude || lat),
        lng: Number(item.hotel?.longitude || lng),
      };
    });

    const payload = { live: liveHotels.length > 0, hotels: liveHotels };
    if (payload.live) setCached(cacheKey, payload, 3600_000);
    return res.json(payload);
  } catch {
    return res.json({ live: false, hotels: [] });
  }
});

// Live Transit Schedules via OpenTripPlanner (OTP) or Transitland GTFS API
app.get('/api/live/transit', async (req, res) => {
  const fromLat = Number(req.query?.fromLat);
  const fromLng = Number(req.query?.fromLng);
  const toLat = Number(req.query?.toLat);
  const toLng = Number(req.query?.toLng);
  if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
    return res.status(400).json({ error: 'valid coordinates required' });
  }

  const otpUrl = process.env.OTP_URL; // e.g. http://localhost:8080
  if (otpUrl) {
    try {
      const r = await fetch(
        `${otpUrl.replace(/\/$/, '')}/otp/routers/default/plan?fromPlace=${fromLat},${fromLng}&toPlace=${toLat},${toLng}&mode=TRANSIT,WALK&numItineraries=1`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (r.ok) {
        const data = await r.json();
        const itin = data?.plan?.itineraries?.[0];
        if (itin) {
          const transitLeg = (itin.legs || []).find((l) => l.mode !== 'WALK') || itin.legs?.[0];
          return res.json({
            live: true,
            source: 'OpenTripPlanner',
            durationMinutes: Math.max(1, Math.round((itin.duration || 600) / 60)),
            mode: transitLeg?.mode === 'SUBWAY' || transitLeg?.mode === 'RAIL' ? 'metro' : transitLeg?.mode === 'BUS' ? 'bus' : 'walk',
            lineName: transitLeg?.routeShortName || transitLeg?.route || 'GTFS Transit',
          });
        }
      }
    } catch {
      // fall through
    }
  }

  const transitlandKey = process.env.TRANSITLAND_API_KEY;
  if (transitlandKey) {
    try {
      const r = await fetch(
        `https://transit.land/api/v2/rest/routes?lat=${fromLat}&lon=${fromLng}&radius=800&apikey=${encodeURIComponent(transitlandKey)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (r.ok) {
        const data = await r.json();
        const route = data?.routes?.[0];
        if (route) {
          return res.json({
            live: true,
            source: 'Transitland GTFS',
            mode: route.route_type === 1 || route.route_type === 2 ? 'metro' : 'bus',
            lineName: route.route_short_name || route.route_long_name || 'Local GTFS Line',
          });
        }
      }
    } catch {
      // fall through
    }
  }

  return res.json({ live: false });
});

// Serve production static bundle when running in production mode
if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      maxAge: '1d',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
          res.setHeader('Cache-Control', 'no-store, max-age=0');
        }
      },
    })
  );
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 4000);
if (process.env.WAYFARER_NO_LISTEN !== '1') {
  app.listen(PORT, () => {
    console.log(`Wayfarer Production Server (SQLite WAL + Cached Proxy) running on http://localhost:${PORT}`);
  });
}

export { app, db, escapeCsvCell, extractJsonObject, getCached, setCached };
