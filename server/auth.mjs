import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { DATA_DIR, db } from './db.mjs';

const scryptAsync = promisify(crypto.scrypt);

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

export const BETA_ACCESS_CODE = (process.env.BETA_ACCESS_CODE || '').trim();
export const DEMO_USER_ENABLED =
  process.env.NODE_ENV !== 'production' ||
  process.env.ALLOW_DEMO_USER === 'true' ||
  Boolean(BETA_ACCESS_CODE);

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scryptAsync(password, salt, 64);
  return `${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash).split(':');
  if (!salt || !key) return false;
  const keyBuf = Buffer.from(key, 'hex');
  const derived = await scryptAsync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

// Seed a demo traveler account only in dev, invite-gated beta, or when explicitly opted in
export async function seedDemoUser() {
  if (!DEMO_USER_ENABLED) return;
  const demoExists = db.prepare('SELECT id FROM users WHERE gmail = ?').get('demo@gmail.com');
  if (!demoExists) {
    db.prepare(
      'INSERT INTO users (id, name, gmail, native_country, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      crypto.randomUUID(),
      'Demo Traveler',
      'demo@gmail.com',
      'India',
      await hashPassword('demo123'),
      new Date().toISOString()
    );
  }
}

export function signSessionToken(user) {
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

export function verifySessionToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [payload, sig] = parts;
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

export function signVoterId(voterId) {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(`voter:${voterId}`).digest('base64url');
  return `${voterId}.${sig}`;
}

export function verifyVoterToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [voterId, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(`voter:${voterId}`).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return voterId;
}

export function verifyBetaCode(provided) {
  if (!BETA_ACCESS_CODE) return true;
  const candidate = String(provided || '').trim();
  const expectedBuf = Buffer.from(BETA_ACCESS_CODE, 'utf8');
  const candidateBuf = Buffer.from(candidate, 'utf8');
  if (expectedBuf.length !== candidateBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const map = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const rawVal = part.slice(idx + 1).trim();
      try {
        map[key] = decodeURIComponent(rawVal);
      } catch {
        // Ignore malformed percent-encoding instead of throwing URIError (500)
      }
    }
  }
  return map;
}

export function isSecureRequest(req) {
  if (process.env.FORCE_SECURE_COOKIE === 'true') return true;
  if (!req) return process.env.NODE_ENV === 'production';
  const forwardedProto = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  return Boolean(req.secure || forwardedProto === 'https');
}

export function buildSessionCookie(token, maxAge = 604800, req = null) {
  const secure = isSecureRequest(req) ? '; Secure' : '';
  return `wayfarer_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function requireAuth(req, res, next) {
  const cookies = parseCookies(req);
  const session = verifySessionToken(cookies.wayfarer_session);
  if (!session) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  req.user = session;
  next();
}
