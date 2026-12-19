import { app } from './app.mjs';
import { parseCookies, seedDemoUser, verifySessionToken } from './auth.mjs';
import { clearMemoryCache, getCached, setCached } from './cache.mjs';
import { db } from './db.mjs';
import { extractJsonObject } from './routes/ai.mjs';
import { sanitizeOverpassString } from './routes/proxy.mjs';
import { escapeCsvCell, validateTripPayload } from './routes/trips.mjs';

await seedDemoUser();

const PORT = Number(process.env.PORT || 4000);
if (process.env.WAYFARER_NO_LISTEN !== '1') {
  app.listen(PORT, () => {
    console.log(`Wayfarer Production Server (SQLite WAL + Cached Proxy) running on http://localhost:${PORT}`);
  });
}

export {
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
};
