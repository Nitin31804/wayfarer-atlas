import { db } from './db.mjs';

// Bounded sliding-window rate limiter with per-bucket caps
const rateLimitBuckets = new Map();
export function checkRateLimit(req, res, bucket = 'default', maxRequests = 30) {
  const ip = req.ip || 'local';
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (rateLimitBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= maxRequests) {
    res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
    return false;
  }
  recent.push(now);
  rateLimitBuckets.set(key, recent);
  if (rateLimitBuckets.size > 10_000) rateLimitBuckets.clear();
  return true;
}

// Persistent SQLite + In-Memory TTL Cache (honors per-entry ttlMs)
const proxyCache = new Map();

export function clearMemoryCache() {
  proxyCache.clear();
}

export function getCached(key) {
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

export function setCached(key, value, ttlMs) {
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
