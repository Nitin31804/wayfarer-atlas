import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { BETA_ACCESS_CODE, requireAuth } from './auth.mjs';
import { checkRateLimit } from './cache.mjs';
import { DIST_DIR } from './db.mjs';
import aiRouter from './routes/ai.mjs';
import authRouter from './routes/auth.mjs';
import liveRouter from './routes/live.mjs';
import proxyRouter from './routes/proxy.mjs';
import tripsRouter, { exportTripsCsvHandler } from './routes/trips.mjs';

export const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://api.open-meteo.com https://en.wikipedia.org https://commons.wikimedia.org",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ')
  );
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mode: 'sqlite-wal' });
});

app.use('/api/auth', authRouter);
app.use('/api/trips', tripsRouter);
app.get('/api/export/excel', requireAuth, exportTripsCsvHandler);

// Always rate-limit proxy, AI, and live endpoints; require auth when BETA_ACCESS_CODE is active
app.use('/api/proxy', (req, res, next) => {
  if (!checkRateLimit(req, res, 'proxy', 60)) return;
  if (!BETA_ACCESS_CODE) return next();
  return requireAuth(req, res, next);
});
app.use('/api/live', (req, res, next) => {
  if (!checkRateLimit(req, res, 'live', 30)) return;
  if (!BETA_ACCESS_CODE) return next();
  return requireAuth(req, res, next);
});
app.use('/api/ai', (req, res, next) => {
  if (!checkRateLimit(req, res, 'ai', 10)) return;
  if (!BETA_ACCESS_CODE) return next();
  return requireAuth(req, res, next);
});

app.use('/api/proxy', proxyRouter);
app.use('/api/live', liveRouter);
app.use('/api/ai', aiRouter);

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
