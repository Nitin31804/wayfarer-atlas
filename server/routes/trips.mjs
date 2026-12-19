import crypto from 'node:crypto';
import { Router } from 'express';
import {
  isSecureRequest,
  parseCookies,
  requireAuth,
  signVoterId,
  verifySessionToken,
  verifyVoterToken,
} from '../auth.mjs';
import { checkRateLimit } from '../cache.mjs';
import { db, withTransaction } from '../db.mjs';

const router = Router();

const VALID_CURRENCIES = new Set(['USD', 'EUR', 'GBP', 'INR', 'JPY']);

export function validateTripPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const clean = {};
  if (typeof raw.tripMode === 'string') clean.tripMode = raw.tripMode.trim().slice(0, 32);
  if (typeof raw.originPlace === 'string') clean.originPlace = raw.originPlace.trim().slice(0, 120);
  if (Number.isFinite(Number(raw.friendsCount))) {
    clean.friendsCount = Math.max(1, Math.min(50, Math.round(Number(raw.friendsCount))));
  }
  if (typeof raw.currency === 'string' && VALID_CURRENCIES.has(raw.currency)) {
    clean.currency = raw.currency;
  }
  if (Number.isFinite(Number(raw.totalBudget))) {
    clean.totalBudget = Math.max(0, Math.min(100_000_000, Number(raw.totalBudget)));
  }
  if (Number.isFinite(Number(raw.days))) {
    clean.days = Math.max(1, Math.min(60, Math.round(Number(raw.days))));
  }
  if (typeof raw.mode === 'string') clean.mode = raw.mode.trim().slice(0, 32);
  if (typeof raw.activeCityId === 'string') clean.activeCityId = raw.activeCityId.slice(0, 120);
  if (Array.isArray(raw.selectedCityIds)) {
    clean.selectedCityIds = raw.selectedCityIds
      .filter((id) => typeof id === 'string')
      .slice(0, 30)
      .map((id) => id.slice(0, 120));
  }
  if (Array.isArray(raw.includedPlaceIds)) {
    clean.includedPlaceIds = raw.includedPlaceIds
      .filter((id) => typeof id === 'string')
      .slice(0, 100)
      .map((id) => id.slice(0, 120));
  }
  if (raw.activeHotelId === null || typeof raw.activeHotelId === 'string') {
    clean.activeHotelId = raw.activeHotelId ? raw.activeHotelId.slice(0, 120) : null;
  }
  if (Array.isArray(raw.cities)) {
    clean.cities = raw.cities
      .filter((c) => typeof c === 'string')
      .slice(0, 30)
      .map((c) => c.trim().slice(0, 80));
  }
  if (Array.isArray(raw.stops)) {
    clean.stops = raw.stops
      .filter((s) => s && typeof s === 'object' && !Array.isArray(s))
      .slice(0, 100)
      .map((s) => ({
        id: String(s.id || '').slice(0, 120),
        name: String(s.name || '').trim().slice(0, 140),
        kind: String(s.kind || 'place').trim().slice(0, 32),
      }))
      .filter((s) => s.id && s.name);
  }
  return clean;
}

export function escapeCsvCell(val) {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

router.get('/', requireAuth, (req, res) => {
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

router.post('/', requireAuth, (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 140);
  const countryName = String(req.body?.countryName || '').trim().slice(0, 80);
  const payload = validateTripPayload(req.body?.payload);
  if (!title || !payload) {
    return res.status(400).json({ error: 'title and valid plain-object payload are required.' });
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

router.delete('/:id', requireAuth, (req, res) => {
  const deleted = withTransaction(() => {
    const info = db
      .prepare('DELETE FROM saved_trips WHERE id = ? AND gmail = ?')
      .run(req.params.id, req.user.gmail);
    if (info.changes === 0) return false;
    db.prepare('DELETE FROM trip_votes WHERE trip_id = ?').run(req.params.id);
    db.prepare('DELETE FROM trip_voter_log WHERE trip_id = ?').run(req.params.id);
    return true;
  });
  if (!deleted) {
    return res.status(404).json({ error: 'Trip not found.' });
  }
  res.json({ ok: true });
});

// Public read-only shared trip view + friend voting
router.get('/share/:id', (req, res) => {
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

router.post('/share/:id/vote', (req, res) => {
  if (!checkRateLimit(req, res, 'vote', 30)) return;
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
    const secure = isSecureRequest(req) ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `wayfarer_voter=${encodeURIComponent(signVoterId(anonId))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`
    );
  }

  const result = withTransaction(() => {
    const existingVote = db
      .prepare('SELECT direction FROM trip_voter_log WHERE trip_id = ? AND stop_id = ? AND voter_id = ?')
      .get(tripId, stopId, voterId);

    if (existingVote?.direction === direction) {
      const current = db
        .prepare('SELECT up_votes, down_votes FROM trip_votes WHERE trip_id = ? AND stop_id = ?')
        .get(tripId, stopId);
      return {
        stopId,
        up: current?.up_votes || 0,
        down: current?.down_votes || 0,
        userVote: direction,
        duplicate: true,
      };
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
    return { stopId, up: updated?.up_votes || 0, down: updated?.down_votes || 0, userVote: direction };
  });

  res.json(result);
});

export function exportTripsCsvHandler(req, res) {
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
}

export default router;
