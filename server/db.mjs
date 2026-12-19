import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.WAYFARER_DATA_DIR
  ? path.resolve(process.env.WAYFARER_DATA_DIR)
  : path.join(ROOT_DIR, 'data');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');
export const DB_PATH = path.join(DATA_DIR, 'wayfarer.db');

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

// Concurrent SQLite database in WAL mode
export const db = new DatabaseSync(DB_PATH);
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

export function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}
