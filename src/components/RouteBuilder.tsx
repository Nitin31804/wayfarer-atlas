import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Bus,
  Calendar,
  Clock,
  Copy,
  Eye,
  Footprints,
  Globe,
  Loader2,
  Navigation,
  Plane,
  Share2,
  TrainFront,
  Trash2,
  Utensils,
} from 'lucide-react';
import { CURRENCY_RATES } from '../data/countries';
import type {
  CityData,
  CountryData,
  CurrencyCode,
  Hotel,
  OptimizedRoute,
  RouteMode,
  TripMode,
  VisitorType,
} from '../types/travel';
import { formatCurrency, haversineKm, isSouthAsiaCountry } from '../utils/routeOptimizer';

export interface SavedTripRecord {
  id: string;
  title: string;
  countryName: string;
  createdAt: string;
  payload?: {
    tripMode?: TripMode;
    originPlace?: string;
    friendsCount?: number;
    currency?: CurrencyCode;
    totalBudget?: number;
    days?: number;
    mode?: RouteMode;
    activeCityId?: string;
    selectedCityIds?: string[];
    includedPlaceIds?: string[];
    activeHotelId?: string | null;
    stops?: { id: string; name: string; kind: string }[];
  };
}

interface RouteBuilderProps {
  tripMode: TripMode;
  originPlace: string;
  friendsCount: number;
  country: CountryData | null;
  selectedCities: CityData[];
  activeCity: CityData | null;
  activeHotel: Hotel | null;
  onSelectActiveCity: (cityId: string) => void;
  route: OptimizedRoute;
  mode: RouteMode;
  onModeChange: (m: RouteMode) => void;
  currency: CurrencyCode;
  visitorType: VisitorType;
  totalBudget: number;
  days: number;
  startTime?: string;
  availableHours?: number;
  activeDayFilter?: number | null;
  onSelectDayFilter?: (day: number | null) => void;
  onOpenStreetView: (target: { name: string; lat: number; lng: number }) => void;
  onLoadTrip?: (trip: SavedTripRecord) => void;
}

export function RouteBuilder({
  tripMode,
  originPlace,
  friendsCount,
  country,
  selectedCities,
  activeCity,
  activeHotel,
  onSelectActiveCity,
  route,
  mode,
  onModeChange,
  currency,
  totalBudget,
  days,
  startTime = '09:00',
  availableHours = 8,
  activeDayFilter = null,
  onSelectDayFilter,
  onOpenStreetView,
  onLoadTrip,
}: RouteBuilderProps) {
  const [savingTrip, setSavingTrip] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const [savedTrips, setSavedTrips] = useState<SavedTripRecord[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [countryInfoState, setCountryInfoState] = useState<{
    countryName: string;
    data: {
      found?: boolean;
      currencies?: string[];
      languages?: string[];
      callingCode?: string;
      drivingSide?: string;
      timezone?: string;
    };
  } | null>(null);

  useEffect(() => {
    if (tripMode !== 'country' || !country?.name) {
      return;
    }
    const targetName = country.name;
    let active = true;
    fetch(`/api/proxy/country-info?country=${encodeURIComponent(targetName)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.found) {
          setCountryInfoState({ countryName: targetName, data });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tripMode, country?.name]);

  const countryInfo =
    tripMode === 'country' && country?.name && countryInfoState?.countryName === country.name
      ? countryInfoState.data
      : null;

  const placeStops = route.stops.filter((s) => s.kind === 'place');
  const cityDays = Math.max(1, Math.round(days / Math.max(1, selectedCities.length)));
  const stopsPerDay = Math.max(1, Math.ceil(placeStops.length / cityDays));
  const southAsia = isSouthAsiaCountry(country?.code);

  async function handleSaveTrip() {
    if (!activeCity || placeStops.length === 0) return;
    setSavingTrip(true);
    setSaveNotice(null);
    try {
      const title =
        tripMode === 'picnic'
          ? `1-Day Picnic: ${activeCity.name}`
          : `${days}d ${country?.name || activeCity.name} (${selectedCities.map((c) => c.name).join(', ')})`;
      const countryName = country?.name || activeCity.name;

      // Prevent duplicate identical saves
      const existingCheck = await fetch('/api/trips').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const existingList: SavedTripRecord[] = Array.isArray(existingCheck?.trips) ? existingCheck.trips : savedTrips;
      const duplicate = existingList.find(
        (t) =>
          t.title === title &&
          t.countryName === countryName &&
          (t.payload?.stops?.length || 0) === route.stops.length
      );
      if (duplicate) {
        setSavedTrips(existingList);
        setSaveNotice('Already saved in your trips ✓');
        return duplicate.id;
      }

      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          countryName,
          payload: {
            tripMode,
            originPlace,
            friendsCount,
            currency,
            totalBudget,
            days,
            mode,
            activeCityId: activeCity.id,
            selectedCityIds: selectedCities.map((c) => c.id),
            includedPlaceIds: placeStops.map((s) => s.id),
            activeHotelId: activeHotel?.id ?? null,
            stops: route.stops.map((s) => ({ id: s.id, name: s.name, kind: s.kind })),
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setSaveNotice(err.error || 'Could not save trip.');
        return null;
      } else {
        const data = await res.json().catch(() => ({}));
        setSaveNotice('Saved to your account!');
        if (showSaved) void loadSavedTrips();
        return data?.trip?.id || null;
      }
    } catch {
      setSaveNotice('Network error saving trip.');
      return null;
    } finally {
      setSavingTrip(false);
    }
  }

  async function handleShareTrip() {
    const id = await handleSaveTrip();
    if (!id) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setSaveNotice('Share link copied! Send it to friends to vote.');
    } catch {
      setSaveNotice(`Share link: ?share=${id}`);
    }
  }

  const googleMapsUrl = (() => {
    if (route.stops.length < 2) return null;
    const origin = `${route.stops[0].lat},${route.stops[0].lng}`;
    const dest = `${route.stops[route.stops.length - 1].lat},${route.stops[route.stops.length - 1].lng}`;
    const mid = route.stops
      .slice(1, -1)
      .slice(0, 8)
      .map((s) => `${s.lat},${s.lng}`)
      .join('|');
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}${mid ? `&waypoints=${encodeURIComponent(mid)}` : ''}`;
  })();

  async function loadSavedTrips() {
    setLoadingSaved(true);
    try {
      const res = await fetch('/api/trips');
      if (res.ok) {
        const data = await res.json();
        setSavedTrips(Array.isArray(data?.trips) ? data.trips : []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingSaved(false);
    }
  }

  async function handleDeleteTrip(id: string) {
    try {
      const res = await fetch(`/api/trips/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        setSavedTrips((prev) => prev.filter((t) => t.id !== id));
      }
    } catch {
      // ignore
    }
  }
  const rate = CURRENCY_RATES[currency];
  const budgetUsd = totalBudget / rate.perUsd;
  const hotelCostUsd =
    tripMode !== 'picnic' && activeHotel ? activeHotel.pricePerNightUsd * cityDays : 0;
  const totalCostUsd =
    route.totalTransitCostUsd + route.totalEntryAndMealCostUsd + hotelCostUsd;
  const withinBudget = totalCostUsd <= budgetUsd;

  function fmtMoney(usd: number) {
    return formatCurrency(usd, currency, false);
  }

  function fmtDuration(mins: number) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  async function handleCopyItinerary() {
    if (!activeCity || route.stops.length === 0) return;
    const lines = [
      `Wayfarer Atlas — ${activeCity.name}, ${country?.name || ''}`,
      `${tripMode === 'picnic' ? '1-Day Picnic' : `${days}-Day Trip`} · Total: ${fmtMoney(totalCostUsd)} (${route.totalDistanceKm} km)`,
      ...(activeHotel && tripMode !== 'picnic'
        ? [`Stay: ${activeHotel.name} (${fmtMoney(activeHotel.pricePerNightUsd)}/night × ${cityDays} nights)`]
        : []),
      '',
      ...route.stops.map((s, i) => `${i + 1}. ${s.name}${s.costUsd > 0 ? ` (${fmtMoney(s.costUsd)})` : ''}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setSaveNotice('Itinerary copied as text!');
    } catch {
      setSaveNotice('Could not copy to clipboard.');
    }
  }

  const intercityLegs = selectedCities.slice(0, -1).map((fromCity, i) => {
    const toCity = selectedCities[i + 1];
    const distKm = haversineKm(
      fromCity.departureHub.lat,
      fromCity.departureHub.lng,
      toCity.departureHub.lat,
      toCity.departureHub.lng
    );
    const isFlight = distKm > 550;
    const mins = isFlight ? Math.round((distKm / 700) * 60 + 95) : Math.round((distKm / 180) * 60 + 20);
    const costUsd = isFlight ? Math.round(65 + distKm * 0.08) : Math.round(14 + distKm * 0.14);
    return { fromCity, toCity, distKm: Math.round(distKm), isFlight, mins, costUsd };
  });

  return (
    <div>
      {activeCity && (
        <div
          className="section-card"
          style={{
            padding: '9px 12px',
            marginBottom: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleSaveTrip}
              disabled={savingTrip || placeStops.length === 0}
              className="chip selected"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: placeStops.length === 0 ? 'not-allowed' : 'pointer' }}
            >
              {savingTrip ? <Loader2 size={13} /> : <BookmarkPlus size={13} />}
              {savingTrip ? 'Saving...' : 'Save Trip'}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !showSaved;
                setShowSaved(next);
                if (next) void loadSavedTrips();
              }}
              className="chip"
              style={{ cursor: 'pointer' }}
            >
              {showSaved ? 'Hide Saved' : 'Saved Trips'}
            </button>
            <button
              type="button"
              onClick={handleShareTrip}
              disabled={savingTrip || placeStops.length === 0}
              className="chip"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: placeStops.length === 0 ? 'not-allowed' : 'pointer' }}
            >
              <Share2 size={13} color="#8ab4f8" /> Share with Friends
            </button>
            <button
              type="button"
              onClick={handleCopyItinerary}
              disabled={placeStops.length === 0}
              className="chip"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: placeStops.length === 0 ? 'not-allowed' : 'pointer' }}
            >
              <Copy size={13} color="#c58af9" /> Copy Text
            </button>
            {googleMapsUrl && (
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="chip"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  textDecoration: 'none',
                  background: 'rgba(16, 185, 129, 0.16)',
                  borderColor: 'rgba(16, 185, 129, 0.45)',
                  color: '#81c995',
                }}
              >
                <Navigation size={13} /> Open in Google Maps
              </a>
            )}
            {saveNotice && (
              <span style={{ fontSize: '0.74rem', color: '#86efac', fontWeight: 600 }}>
                {saveNotice}
              </span>
            )}
          </div>

          {showSaved && (
            <div style={{ borderTop: '1px solid rgba(148, 163, 184, 0.2)', paddingTop: 8 }}>
              {loadingSaved ? (
                <div style={{ fontSize: '0.75rem', color: '#9aa0a6' }}>Loading saved trips...</div>
              ) : savedTrips.length === 0 ? (
                <div style={{ fontSize: '0.75rem', color: '#9aa0a6' }}>No saved trips yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {savedTrips.map((t) => (
                    <div
                      key={t.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: '0.76rem',
                        color: 'var(--text)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onLoadTrip?.(t);
                          setShowSaved(false);
                          setSaveNotice(`Loaded "${t.title}"`);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--text)',
                          textAlign: 'left',
                          cursor: 'pointer',
                          padding: '4px 2px',
                          flex: 1,
                          fontFamily: 'inherit',
                          fontSize: '0.76rem',
                        }}
                        title="Click to load this saved trip"
                      >
                        <strong>{t.title}</strong> · {t.countryName}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTrip(t.id)}
                        aria-label={`Delete ${t.title}`}
                        title="Delete saved trip"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#f87171',
                          cursor: 'pointer',
                          padding: 2,
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {selectedCities.length > 1 && (
        <div className="quick-chips" style={{ marginTop: 0, marginBottom: 10 }}>
          {selectedCities.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip ${activeCity?.id === c.id ? 'selected' : ''}`}
              onClick={() => onSelectActiveCity(c.id)}
            >
              {c.name} Route
            </button>
          ))}
        </div>
      )}

      {tripMode === 'picnic' && activeCity && (
        <div
          className="section-card"
          style={{
            padding: '10px 13px',
            background: 'rgba(56, 189, 248, 0.1)',
            borderColor: 'rgba(56, 189, 248, 0.3)',
          }}
        >
          <div style={{ fontSize: '0.72rem', color: '#8ab4f8', fontWeight: 700, marginBottom: 3 }}>
            1-DAY PICNIC START ({friendsCount === 0 ? 'SOLO TRAVELER' : friendsCount === 1 ? '1 FRIEND' : `${friendsCount} FRIENDS`})
          </div>
          <div style={{ fontSize: '0.77rem', color: 'var(--text)' }}>
            From <strong>{activeCity.picnicStart?.originName || originPlace || 'Home'}</strong>
            {activeCity.picnicStart?.nearestMetro && (
              <>
                {' '}→ 🚇 <strong>{activeCity.picnicStart.nearestMetro.name}</strong>
              </>
            )}
            {placeStops[0] ? (
              <>
                {' '}→ <strong>#1 {placeStops[0].name}</strong>
              </>
            ) : (
              <>
                {' '}→ <strong>{activeCity.name}</strong>
              </>
            )}{' '}
            {friendsCount > 1 ? `(Auto fares split ${friendsCount} ways)` : '(Solo fare)'}
          </div>
          {route.stops.length > 0 && (() => {
            const totalMins =
              route.totalTransitMinutes + route.stops.reduce((sum, st) => sum + st.durationMinutes, 0);
            const [sh, sm] = startTime.split(':').map((n) => Number(n) || 0);
            const endTotalMins = sh * 60 + sm + totalMins;
            const endH = String(Math.floor(endTotalMins / 60) % 24).padStart(2, '0');
            const endM = String(endTotalMins % 60).padStart(2, '0');
            const feasible = totalMins <= availableHours * 60;
            return (
              <div
                style={{
                  marginTop: 6,
                  padding: '5px 8px',
                  borderRadius: 8,
                  background: feasible ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.18)',
                  color: feasible ? '#81c995' : '#fcd34d',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                }}
              >
                {feasible
                  ? `✓ Feasible same-day return by ~${endH}:${endM} (${fmtDuration(totalMins)} total within ${availableHours}h window)`
                  : `⚠ Needs ${fmtDuration(totalMins)} (returns ~${endH}:${endM}) — exceeds your ${availableHours}h window; remove 1–2 stops`}
              </div>
            );
          })()}
        </div>
      )}

      {tripMode === 'country' && country && countryInfo?.found && (
        <div
          className="section-card"
          style={{
            padding: '10px 13px',
            background: 'rgba(139, 92, 246, 0.1)',
            borderColor: 'rgba(139, 92, 246, 0.3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.74rem', color: '#c58af9', fontWeight: 700, marginBottom: 5 }}>
            <Globe size={13} /> INTERNATIONAL TRAVEL ESSENTIALS ({country.flag} {country.name.toUpperCase()})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6, fontSize: '0.73rem', color: 'var(--text)' }}>
            {countryInfo.currencies && countryInfo.currencies.length > 0 && (
              <div><span style={{ color: '#9aa0a6' }}>Currency:</span> <strong>{countryInfo.currencies.join(', ')}</strong></div>
            )}
            {countryInfo.languages && countryInfo.languages.length > 0 && (
              <div><span style={{ color: '#9aa0a6' }}>Languages:</span> <strong>{countryInfo.languages.join(', ')}</strong></div>
            )}
            {countryInfo.callingCode && (
              <div><span style={{ color: '#9aa0a6' }}>Dial Code:</span> <strong className="mono">{countryInfo.callingCode}</strong></div>
            )}
            {countryInfo.drivingSide && (
              <div><span style={{ color: '#9aa0a6' }}>Driving:</span> <strong style={{ textTransform: 'capitalize' }}>{countryInfo.drivingSide}-hand</strong></div>
            )}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#9aa0a6', marginTop: 6 }}>
            eSIM / local SIM recommended on arrival. Verify official embassy visa & entry rules before booking.
          </div>
        </div>
      )}

      {intercityLegs.length > 0 && tripMode !== 'picnic' && (
        <div className="section-card" style={{ padding: '11px 13px' }}>
          <div className="section-title" style={{ marginBottom: 6 }}>
            Intercity Connector ({selectedCities.map((c) => c.name).join(' → ')})
          </div>
          {intercityLegs.map((ic) => (
            <div
              key={`${ic.fromCity.id}-${ic.toCity.id}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.75rem',
                padding: '4px 0',
                color: 'var(--text)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                {ic.isFlight ? <Plane size={13} color="#8ab4f8" /> : <TrainFront size={13} color="#8ab4f8" />}
                {ic.fromCity.name} → {ic.toCity.name}
              </span>
              <span className="mono" style={{ color: '#8ab4f8', fontWeight: 700 }}>
                {fmtDuration(ic.mins)} · ~{fmtMoney(ic.costUsd)} ({ic.distKm} km)
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="section-card">
        <h2 className="serif" style={{ margin: '0 0 8px', fontSize: '1.05rem' }}>
          {activeCity ? `${activeCity.name} (${cityDays}-Day Route)` : 'Route Optimizer'}
        </h2>

        {/* Day-by-Day Filter Pills for Multi-Day Trips */}
        {cityDays > 1 && onSelectDayFilter && (
          <div className="quick-chips" style={{ marginTop: 0, marginBottom: 8 }}>
            <button
              type="button"
              className={`chip ${activeDayFilter === null ? 'selected' : ''}`}
              onClick={() => onSelectDayFilter(null)}
            >
              All Days
            </button>
            {Array.from({ length: cityDays }, (_, d) => d + 1).map((day) => (
              <button
                key={day}
                type="button"
                className={`chip ${activeDayFilter === day ? 'selected' : ''}`}
                onClick={() => onSelectDayFilter(day)}
              >
                Day {day}
              </button>
            ))}
          </div>
        )}

        <div className="quick-chips" style={{ marginTop: 0 }}>
          {(
            [
              { id: 'balanced', label: 'Balanced' },
              { id: 'budget', label: 'Least Budget' },
              { id: 'time', label: 'Shortest Time' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`chip ${mode === opt.id ? 'selected' : ''}`}
              onClick={() => onModeChange(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {route.stops.length === 0 ? (
        <div className="section-card" style={{ textAlign: 'center', color: '#9aa0a6', fontSize: '0.85rem' }}>
          Select at least one place in {activeCity?.name || 'your city'} to generate the route.
        </div>
      ) : (
        <>
          <div
            className="section-card"
            style={{
              background: withinBudget ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              borderColor: withinBudget ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)',
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
              <div>
                <div style={{ fontSize: '0.68rem', color: '#9aa0a6', fontWeight: 700 }}>TRANSIT TIME</div>
                <div className="mono" style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text)' }}>
                  {fmtDuration(route.totalTransitMinutes)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.68rem', color: '#9aa0a6', fontWeight: 700 }}>TRANSIT COST</div>
                <div className="mono" style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text)' }}>
                  {fmtMoney(route.totalTransitCostUsd)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.68rem', color: '#9aa0a6', fontWeight: 700 }}>CITY TOTAL</div>
                <div
                  className="mono"
                  style={{ fontWeight: 700, fontSize: '0.96rem', color: withinBudget ? '#81c995' : '#f87171' }}
                >
                  {fmtMoney(totalCostUsd)}
                </div>
              </div>
            </div>
            <div style={{ fontSize: '0.73rem', textAlign: 'center', marginTop: 8, fontWeight: 600, color: withinBudget ? '#81c995' : '#f28b82' }}>
              {withinBudget
                ? `Street-routed loop (${route.totalDistanceKm} km) — within ${rate.symbol}${totalBudget.toLocaleString()} budget ✓`
                : `Exceeds ${rate.symbol}${totalBudget.toLocaleString()} budget — switch to Least Budget`}
            </div>
          </div>

          <div>
            {route.stops.map((stop, idx) => {
              const leg = route.legs[idx];
              const placeIndex = placeStops.findIndex((p) => p.id === stop.id);
              const dayNumber = stop.kind === 'place' ? Math.floor(placeIndex / stopsPerDay) + 1 : 1;
              if (activeDayFilter !== null && stop.kind === 'place' && dayNumber !== activeDayFilter) {
                return null;
              }
              const showDayHeader =
                stop.kind === 'place' && (placeIndex % stopsPerDay === 0 || (activeDayFilter !== null && placeIndex === 0));

              const dayStartIdx =
                stop.kind === 'place'
                  ? route.stops.findIndex(
                      (s) =>
                        s.kind === 'place' &&
                        Math.floor(placeStops.findIndex((p) => p.id === s.id) / stopsPerDay) + 1 === dayNumber
                    )
                  : 0;
              const effectiveStartIdx = dayNumber > 1 && dayStartIdx >= 0 ? dayStartIdx : 0;
              const prevStopsMins = route.stops
                .slice(effectiveStartIdx, idx)
                .reduce((sum, s) => sum + (s.kind === 'origin' || s.kind === 'hub' ? 0 : Math.min(s.durationMinutes || 60, 90)), 0);
              const prevLegsMins = route.legs
                .slice(effectiveStartIdx, idx)
                .reduce((sum, l) => sum + Math.min(l?.durationMinutes || 0, 45), 0);
              const minsFromStart = prevStopsMins + prevLegsMins;
              const rawMins = 9 * 60 + 30 + minsFromStart;
              const totalMins = Math.min(rawMins, 21 * 60 + 30);
              const hh = Math.floor(totalMins / 60);
              const mm = totalMins % 60;
              const ampm = hh >= 12 ? 'PM' : 'AM';
              const clockLabel = `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${ampm}`;

              return (
                <div key={stop.id}>
                  {showDayHeader && (
                    <div className="chapter-pill">
                      <Calendar size={12} /> Day {dayNumber} of {cityDays}
                    </div>
                  )}

                  <div
                    className="photo-card"
                    style={{
                      padding: 12,
                      marginBottom: 4,
                      borderColor:
                        stop.kind === 'origin'
                          ? 'rgba(16, 185, 129, 0.5)'
                          : stop.kind === 'metro'
                            ? 'rgba(56, 189, 248, 0.55)'
                            : stop.kind === 'hub'
                              ? 'rgba(56, 189, 248, 0.5)'
                              : stop.kind === 'restaurant'
                                ? 'rgba(245, 158, 11, 0.4)'
                                : undefined,
                      background:
                        stop.kind === 'origin'
                          ? 'rgba(16, 185, 129, 0.12)'
                          : stop.kind === 'metro'
                            ? 'rgba(14, 165, 233, 0.14)'
                            : stop.kind === 'hub'
                              ? 'rgba(56, 189, 248, 0.12)'
                              : stop.kind === 'restaurant'
                                ? 'rgba(245, 158, 11, 0.1)'
                                : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div
                        className="rank-badge"
                        style={{
                          background:
                            stop.kind === 'origin'
                              ? '#10b981'
                              : stop.kind === 'metro'
                                ? '#0ea5e9'
                                : stop.kind === 'hub'
                                  ? '#0284c7'
                                  : stop.kind === 'restaurant'
                                    ? '#d97706'
                                    : '#0284c7',
                        }}
                      >
                        {stop.kind === 'origin'
                          ? '📍'
                          : stop.kind === 'metro'
                            ? <TrainFront size={13} />
                            : stop.kind === 'hub'
                              ? tripMode === 'picnic' || stop.name.includes('Return Home')
                                ? '🏠'
                                : stop.hubKind === 'airport'
                                  ? '✈'
                                  : '🚉'
                              : stop.kind === 'restaurant'
                                ? <Utensils size={13} />
                                : placeIndex + 1}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span>{stop.name}</span>
                          <span
                            className="mono"
                            style={{
                              fontSize: '0.68rem',
                              color: '#8ab4f8',
                              background: 'rgba(56, 189, 248, 0.12)',
                              padding: '1px 6px',
                              borderRadius: 999,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <Clock size={10} /> {clockLabel}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#9aa0a6' }}>
                          {stop.kind === 'origin'
                            ? 'Live Location · Picnic Start'
                            : stop.kind === 'metro'
                              ? `${stop.metroLine || 'Metro Line'} · Nearest Metro to 1st Stop`
                              : stop.kind === 'hub'
                                ? tripMode === 'picnic' || stop.name.includes('Return Home')
                                  ? 'Same-Day Return Home'
                                  : 'Final Departure Hub · Train / Airport'
                                : stop.kind === 'restaurant'
                                  ? `${stop.cuisine} · Meal Stop`
                                  : stop.city}{' '}
                          {stop.kind !== 'hub' && stop.kind !== 'origin' && stop.kind !== 'metro' && (
                            <>
                              · {stop.durationMinutes} min ·{' '}
                              <span className="mono" style={{ fontWeight: 700, color: '#81c995' }}>
                                {stop.costUsd === 0 ? 'Free' : fmtMoney(stop.costUsd)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      {stop.kind === 'place' && (
                        <button
                          type="button"
                          onClick={() => onOpenStreetView({ name: stop.name, lat: stop.lat, lng: stop.lng })}
                          title="Open In-App Street View"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '4px 8px',
                            borderRadius: 999,
                            background: 'rgba(14, 165, 233, 0.14)',
                            border: '1px solid rgba(56, 189, 248, 0.3)',
                            color: '#8ab4f8',
                            fontSize: '0.67rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                            flexShrink: 0,
                          }}
                        >
                          <Eye size={11} /> Street
                        </button>
                      )}
                    </div>
                  </div>

                  {leg && (
                    <div className={`transit-leg ${leg.mode}`}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span
                          className={`mode-badge ${leg.mode === 'auto' ? 'bus' : leg.mode}`}
                          style={
                            leg.mode === 'auto'
                              ? { background: 'rgba(245, 158, 11, 0.18)', color: '#fdd663' }
                              : undefined
                          }
                        >
                          {leg.mode === 'metro' && <TrainFront size={11} />}
                          {leg.mode === 'bus' && <Bus size={11} />}
                          {leg.mode === 'walk' && <Footprints size={11} />}
                          {leg.mode === 'auto' ? (southAsia ? 'Auto / E-Rickshaw' : 'Cab / Rideshare') : leg.mode}
                        </span>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--text)' }}>
                          {leg.durationMinutes} min · {leg.costUsd === 0 ? 'Free' : fmtMoney(leg.costUsd)} ({leg.distanceKm.toFixed(1)} km)
                        </span>
                      </div>
                      <div style={{ marginTop: 4, fontWeight: 600, color: 'var(--text)' }}>{leg.lineName}</div>
                      {leg.alternative && (
                        <div style={{ marginTop: 3, fontSize: '0.72rem', color: '#9aa0a6' }}>
                          Alt ({leg.alternative.mode.toUpperCase()}): {leg.alternative.lineName} ·{' '}
                          {leg.alternative.durationMinutes} min · {fmtMoney(leg.alternative.costUsd)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
