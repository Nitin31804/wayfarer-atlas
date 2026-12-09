import { useEffect, useState } from 'react';
import { ArrowLeft, MapPin, ThumbsDown, ThumbsUp, Users } from 'lucide-react';
import { CURRENCY_RATES } from '../data/countries';
import type { CurrencyCode } from '../types/travel';

interface SharedStop {
  id: string;
  name: string;
  kind: string;
}

interface SharedTripData {
  id: string;
  title: string;
  countryName: string;
  createdAt: string;
  payload: {
    tripMode?: string;
    originPlace?: string;
    friendsCount?: number;
    currency?: CurrencyCode;
    totalBudget?: number;
    days?: number;
    stops?: SharedStop[];
  };
}

export function SharedTripView({ tripId, onExit }: { tripId: string; onExit: () => void }) {
  const [trip, setTrip] = useState<SharedTripData | null>(null);
  const [votes, setVotes] = useState<Record<string, { up: number; down: number }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/trips/share/${encodeURIComponent(tripId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Not found'))))
      .then((data) => {
        if (!active) return;
        setTrip(data.trip);
        setVotes(data.votes || {});
      })
      .catch(() => {
        if (active) setError('Shared trip not found or was removed.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tripId]);

  async function handleVote(stopId: string, direction: 'up' | 'down') {
    try {
      const res = await fetch(`/api/trips/share/${encodeURIComponent(tripId)}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stopId, direction }),
      });
      if (res.ok) {
        const data = await res.json();
        setVotes((prev) => ({ ...prev, [stopId]: { up: data.up, down: data.down } }));
      }
    } catch {
      // ignore
    }
  }

  const currency = trip?.payload?.currency && trip.payload.currency in CURRENCY_RATES
    ? trip.payload.currency
    : 'USD';
  const symbol = CURRENCY_RATES[currency].symbol;
  const friends = Math.max(1, trip?.payload?.friendsCount || 1);
  const totalBudget = trip?.payload?.totalBudget || 0;
  const perPerson = Math.round(totalBudget / friends);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at top, #0f172a 0%, #020617 70%)',
        color: '#f8fafc',
        padding: '24px 16px',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: '100%', maxWidth: 640 }}>
        <button
          type="button"
          onClick={onExit}
          className="chip"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 16, cursor: 'pointer' }}
        >
          <ArrowLeft size={14} /> Open Wayfarer Atlas
        </button>

        {loading && <div className="section-card">Loading shared trip...</div>}
        {error && <div className="section-card" style={{ color: '#fca5a5' }}>{error}</div>}

        {trip && (
          <div className="section-card" style={{ padding: 20 }}>
            <div style={{ fontSize: '0.75rem', color: '#38bdf8', fontWeight: 700, textTransform: 'uppercase' }}>
              Shared Hangout & Trip Plan · {trip.countryName}
            </div>
            <h1 style={{ margin: '6px 0 10px', fontSize: '1.35rem' }}>{trip.title}</h1>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16, fontSize: '0.82rem', color: '#cbd5e1' }}>
              <span className="chip">
                <Users size={13} style={{ marginRight: 4 }} />
                {friends} {friends === 1 ? 'person' : 'friends'}
              </span>
              {totalBudget > 0 && (
                <span className="chip">
                  Budget: {symbol}{totalBudget.toLocaleString()} ({symbol}{perPerson.toLocaleString()}/person)
                </span>
              )}
              {trip.payload?.days && <span className="chip">{trip.payload.days} day(s)</span>}
            </div>

            <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: 10 }}>
              Vote on stops with your group:
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(trip.payload?.stops || []).map((stop, idx) => {
                const v = votes[stop.id] || { up: 0, down: 0 };
                return (
                  <div
                    key={stop.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'rgba(15, 23, 42, 0.75)',
                      border: '1px solid rgba(148, 163, 184, 0.2)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <MapPin size={15} color="#38bdf8" />
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                          #{idx + 1} {stop.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'capitalize' }}>
                          {stop.kind}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        onClick={() => handleVote(stop.id, 'up')}
                        className="chip"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
                      >
                        <ThumbsUp size={13} color="#4ade80" /> {v.up}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVote(stop.id, 'down')}
                        className="chip"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
                      >
                        <ThumbsDown size={13} color="#f87171" /> {v.down}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
