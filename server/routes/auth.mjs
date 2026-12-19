import crypto from 'node:crypto';
import { Router } from 'express';
import {
  BETA_ACCESS_CODE,
  DEMO_USER_ENABLED,
  buildSessionCookie,
  hashPassword,
  parseCookies,
  signSessionToken,
  verifyBetaCode,
  verifyPassword,
  verifySessionToken,
} from '../auth.mjs';
import { checkRateLimit } from '../cache.mjs';
import { db } from '../db.mjs';

const router = Router();

router.get('/config', (_req, res) => {
  res.json({
    inviteRequired: Boolean(BETA_ACCESS_CODE),
    demoEnabled: DEMO_USER_ENABLED,
  });
});

router.get('/me', (req, res) => {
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

router.post('/logout', (req, res) => {
  res.setHeader('Set-Cookie', buildSessionCookie('', 0, req));
  res.json({ ok: true });
});

router.post('/signup', async (req, res) => {
  if (!checkRateLimit(req, res, 'auth', 20)) return;
  const name = String(req.body?.name || '').trim().slice(0, 100);
  const gmail = String(req.body?.gmail || '').trim().toLowerCase().slice(0, 120);
  const nativeCountry = String(req.body?.nativeCountry || '').trim().slice(0, 80);
  const password = String(req.body?.password || '');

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

  const passwordHash = await hashPassword(password);
  db.prepare(
    'INSERT INTO users (id, name, gmail, native_country, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(newUser.id, newUser.name, newUser.gmail, newUser.nativeCountry, passwordHash, newUser.createdAt);

  // When BETA_ACCESS_CODE is active, require invite-code verification at login instead of issuing a session on signup.
  if (BETA_ACCESS_CODE) {
    return res.status(201).json({ user: newUser, requiresLogin: true });
  }

  const token = signSessionToken(newUser);
  res.setHeader('Set-Cookie', buildSessionCookie(token, 604800, req));
  return res.status(201).json({ user: newUser, requiresLogin: false });
});

router.post('/login', async (req, res) => {
  if (!checkRateLimit(req, res, 'auth', 20)) return;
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

  if (!found || !(await verifyPassword(password, found.password_hash))) {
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
  res.setHeader('Set-Cookie', buildSessionCookie(token, 604800, req));
  return res.json({ user });
});

export default router;
