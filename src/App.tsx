import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown, ChevronUp, Compass, ListOrdered, LogOut, MapPinned, Route, Sparkles } from 'lucide-react';
import { AIChatPanel } from './components/AIChatPanel';
import { AuthGate } from './components/AuthGate';
import { BudgetAndInterests } from './components/BudgetAndInterests';
import { CitiesSelector } from './components/CitiesSelector';
import { CountrySearch } from './components/CountrySearch';
import { PlacesList } from './components/PlacesList';
import { RouteBuilder, type SavedTripRecord } from './components/RouteBuilder';
import type { StreetViewTarget } from './components/StreetViewModal';

const LiveMap = lazy(() =>
  import('./components/LiveMap').then((mod) => ({ default: mod.LiveMap }))
);
const SharedTripView = lazy(() =>
  import('./components/SharedTripView').then((mod) => ({ default: mod.SharedTripView }))
);
const StreetViewModal = lazy(() =>
  import('./components/StreetViewModal').then((mod) => ({ default: mod.StreetViewModal }))
);
import { CURATED_COUNTRIES, CURRENCY_RATES, generateDynamicCountry } from './data/countries';
import { discoverPicnicAroundLocation, enrichCityWithLiveOSM } from './utils/liveDiscovery';
import type {
  CityData,
  CountryData,
  CurrencyCode,
  Hotel,
  InterestCategory,
  Restaurant,
  RouteMode,
  TravelVibe,
  TripMode,
  UserProfile,
  VisitorType,
} from './types/travel';
import { buildCityRoute, haversineKm, rankCityHotels, rankTopPlaces } from './utils/routeOptimizer';

type ActiveTab = 'setup' | 'cities' | 'places' | 'route' | 'ai';

export function App() {
  const [sharedTripId, setSharedTripId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('share');
    } catch {
      return null;
    }
  });
  const [activeDayFilter, setActiveDayFilter] = useState<number | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('wayfarer_user');
      return saved ? (JSON.parse(saved) as UserProfile) : null;
    } catch {
      return null;
    }
  });
  const defaultCountry =
    (currentUser &&
      CURATED_COUNTRIES.find(
        (c) => c.name.trim().toLowerCase() === currentUser.nativeCountry.trim().toLowerCase()
      )) ||
    CURATED_COUNTRIES.find((c) => c.code === 'IN') ||
    CURATED_COUNTRIES[0];

  const [activeCountry, setActiveCountry] = useState<CountryData | null>(defaultCountry);
  const [activeTab, setActiveTab] = useState<ActiveTab>('setup');
  const [sheetState, setSheetState] = useState<'peek' | 'half' | 'full'>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 900 ? 'full' : 'half'
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    (defaultCountry.localCurrency in CURRENCY_RATES
      ? defaultCountry.localCurrency
      : 'INR') as CurrencyCode
  );
  const [visitorType, setVisitorType] = useState<VisitorType>('native');
  const [tripMode, setTripMode] = useState<TripMode>('picnic');
  const [originPlace, setOriginPlace] = useState<string>('Faridabad');
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [originEdited, setOriginEdited] = useState(false);
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const sidebarScrollRef = useRef<HTMLDivElement | null>(null);
  const [friendsCount, setFriendsCount] = useState<number>(4);
  const [totalBudget, setTotalBudget] = useState<number>(5000);
  const [days, setDays] = useState<number>(1);
  const [interests, setInterests] = useState<InterestCategory[]>(['culture', 'food', 'nature']);
  const [vibes, setVibes] = useState<TravelVibe[]>([]);
  const [startTime, setStartTime] = useState<string>('09:00');
  const [availableHours, setAvailableHours] = useState<number>(8);

  // Step 2: User picks 2-3 cities from the Top 10
  const [selectedCityIds, setSelectedCityIds] = useState<string[]>([]);
  const [activeCityId, setActiveCityId] = useState<string>('');

  // Step 3 & 4: Places, Hotels, Restaurants per city
  const [includedPlaceIds, setIncludedPlaceIds] = useState<string[]>([]);
  const [highlightedPlaceId, setHighlightedPlaceId] = useState<string | null>(null);
  const [focusedStateCities, setFocusedStateCities] = useState<CityData[] | null>(null);
  const [selectedStateName, setSelectedStateName] = useState<string | null>(null);
  const [stateMarkers, setStateMarkers] = useState<{ stateName: string; lat: number; lng: number }[]>([]);
  const [streetViewTarget, setStreetViewTarget] = useState<StreetViewTarget | null>(null);
  const [addedRestaurants, setAddedRestaurants] = useState<Record<string, Restaurant[]>>({});
  const [selectedHotelByCity, setSelectedHotelByCity] = useState<Record<string, Hotel>>({});

  // Step 5: Route mode
  const [routeMode, setRouteMode] = useState<RouteMode>('balanced');

  useEffect(() => {
    function handleStreetViewEvent(e: Event) {
      const detail = (e as CustomEvent<StreetViewTarget>).detail;
      if (detail && typeof detail.lat === 'number' && typeof detail.lng === 'number') {
        setStreetViewTarget(detail);
      }
    }
    window.addEventListener('wayfarer:street-view', handleStreetViewEvent);
    return () => window.removeEventListener('wayfarer:street-view', handleStreetViewEvent);
  }, []);

  // Refresh FX rates from free Frankfurter / ECB open API
  useEffect(() => {
    if (!currentUser) return;
    void fetch('/api/proxy/fx')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.live && data.rates) {
          for (const [code, val] of Object.entries(data.rates as Record<string, number>)) {
            if (CURRENCY_RATES[code] && typeof val === 'number' && val > 0) {
              CURRENCY_RATES[code].perUsd = val;
            }
          }
        }
      })
      .catch(() => {});
  }, [currentUser]);

  // Verify HttpOnly session cookie on mount so localStorage never drifts from backend auth
  useEffect(() => {
    void fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((data) => {
        if (data?.user) {
          setCurrentUser(data.user);
          localStorage.setItem('wayfarer_user', JSON.stringify(data.user));
        } else {
          setCurrentUser(null);
          localStorage.removeItem('wayfarer_user');
        }
      })
      .catch(() => {});
  }, []);

  // Silently detect live GPS coordinates when authenticated so the blue location pin appears on the map
  useEffect(() => {
    if (!currentUser || liveCoords || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLiveCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {},
      { timeout: 6000, maximumAge: 120000 }
    );
  }, [currentUser, liveCoords]);

  const dailyBudgetUsd = useMemo(() => {
    const usd = totalBudget / CURRENCY_RATES[currency].perUsd;
    return usd / Math.max(days, 1);
  }, [totalBudget, currency, days]);

  const rankedCities = useMemo(() => {
    if (!activeCountry) return [];
    return [...activeCountry.cities]
      .sort((a, b) => {
        const aScore = a.categories.filter((c) => interests.includes(c)).length;
        const bScore = b.categories.filter((c) => interests.includes(c)).length;
        return bScore - aScore;
      })
      .slice(0, 10);
  }, [activeCountry, interests]);

  const picnicNearbyCities = useMemo(() => {
    if (tripMode !== 'picnic') return rankedCities;
    const pool = activeCountry?.cities?.length ? activeCountry.cities : rankedCities;
    if (pool.length === 0) return [];
    const refLat =
      liveCoords?.lat ??
      originCoords?.lat ??
      (originPlace.toLowerCase().includes('faridabad') ? 28.4089 : pool[0].lat);
    const refLng =
      liveCoords?.lng ??
      originCoords?.lng ??
      (originPlace.toLowerCase().includes('faridabad') ? 77.3178 : pool[0].lng);
    return [...pool].sort(
      (a, b) => haversineKm(refLat, refLng, a.lat, a.lng) - haversineKm(refLat, refLng, b.lat, b.lng)
    );
  }, [tripMode, activeCountry, rankedCities, liveCoords, originCoords, originPlace]);

  const selectedCities = useMemo(() => {
    if (tripMode === 'picnic') {
      const target = picnicNearbyCities.find((c) => c.id === activeCityId) || picnicNearbyCities[0];
      return target ? [target] : [];
    }
    return (activeCountry?.cities || []).filter((c) => selectedCityIds.includes(c.id));
  }, [tripMode, picnicNearbyCities, activeCountry, selectedCityIds, activeCityId]);

  const activeCity = useMemo(() => {
    return selectedCities.find((c) => c.id === activeCityId) || selectedCities[0] || null;
  }, [selectedCities, activeCityId]);

  // Enrich non-flagship cities with real OpenStreetMap landmarks, hotels, restaurants & station hub
  useEffect(() => {
    if (!currentUser || !activeCity || !activeCountry) return;
    let cancelled = false;
    void enrichCityWithLiveOSM(activeCity).then((enriched) => {
      if (cancelled || enriched === activeCity) return;
      setActiveCountry((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          cities: prev.cities.map((c) => (c.id === enriched.id ? enriched : c)),
        };
      });
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser, activeCity, activeCountry]);

  const activeCityPlaces = useMemo(() => {
    if (!activeCity) return [];
    return rankTopPlaces(activeCity.places, interests, dailyBudgetUsd, visitorType, vibes);
  }, [activeCity, interests, dailyBudgetUsd, visitorType, vibes]);

  const selectedPlaceIds = useMemo(
    () => activeCityPlaces.map((p) => p.id).filter((id) => includedPlaceIds.includes(id)),
    [activeCityPlaces, includedPlaceIds]
  );

  const selectedPlaces = useMemo(
    () => activeCityPlaces.filter((p) => selectedPlaceIds.includes(p.id)),
    [activeCityPlaces, selectedPlaceIds]
  );

  const activeCityRoute = useMemo(() => {
    if (!activeCity) {
      return {
        stops: [],
        legs: [],
        totalTransitMinutes: 0,
        totalTransitCostUsd: 0,
        totalEntryAndMealCostUsd: 0,
        totalDistanceKm: 0,
      };
    }
    return buildCityRoute(
      activeCity,
      selectedPlaces,
      addedRestaurants,
      routeMode,
      undefined,
      visitorType,
      tripMode === 'picnic' ? Math.max(1, friendsCount) : 1,
      tripMode === 'picnic',
      activeCountry?.code
    );
  }, [activeCity, selectedPlaces, addedRestaurants, routeMode, visitorType, friendsCount, tripMode, activeCountry?.code]);

  useEffect(() => {
    if (sidebarScrollRef.current) {
      sidebarScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const firstRoutePlace = useMemo(() => {
    const first = activeCityRoute.stops.find((s) => s.kind === 'place');
    return first ? { name: first.name, lat: first.lat, lng: first.lng } : null;
  }, [activeCityRoute]);

  const activeHotel = useMemo(() => {
    if (!activeCity) return null;
    return (
      selectedHotelByCity[activeCity.id] ||
      rankCityHotels(activeCity.hotels, dailyBudgetUsd, firstRoutePlace)[0] ||
      null
    );
  }, [activeCity, selectedHotelByCity, dailyBudgetUsd, firstRoutePlace]);

  // Auto-adjust picnic city & country when the user edits Starting From in 1-Day Picnic mode
  useEffect(() => {
    if (!originEdited || tripMode !== 'picnic' || liveCoords) return;
    const q = originPlace.trim();
    if (q.length < 3) return;

    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/proxy/geocode-place?q=${encodeURIComponent(q)}`);
        const data = await r.json();
        if (!data?.found || typeof data.lat !== 'number' || typeof data.lng !== 'number') return;

        const { lat, lng, country: countryName } = data as {
          lat: number;
          lng: number;
          country?: string;
        };
        setOriginCoords({ lat, lng });

        let targetCountry = activeCountry;
        if (countryName) {
          const matched =
            CURATED_COUNTRIES.find((c) => c.name.toLowerCase() === countryName.toLowerCase()) ||
            generateDynamicCountry(countryName, [lat, lng], [[lat - 2, lng - 2], [lat + 2, lng + 2]]);
          if (!activeCountry || matched.name !== activeCountry.name) {
            handleSelectCountry(matched);
            targetCountry = matched;
          }
        }

        if (targetCountry && targetCountry.cities.length > 0) {
          const closest = [...targetCountry.cities].sort(
            (a, b) => haversineKm(lat, lng, a.lat, a.lng) - haversineKm(lat, lng, b.lat, b.lng)
          )[0];
          if (closest) {
            setActiveCityId(closest.id);
            setSelectedCityIds([closest.id]);
          }
        }
      } catch {
        // ignore geocode lookup errors while typing
      }
    }, 450);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originPlace, originEdited, tripMode, liveCoords]);

  async function loadPicnicSpotsForCoords(
    label: string,
    lat: number,
    lng: number,
    targetCountry?: CountryData | null
  ) {
    const countryToUse = targetCountry || activeCountry;
    if (!countryToUse) return;
    const baseCity = countryToUse.cities[0];
    if (!baseCity) return;
    const picnicCity = await discoverPicnicAroundLocation(label, lat, lng, baseCity);
    const exists = countryToUse.cities.some((c) => c.id === picnicCity.id);
    const updatedCountry: CountryData = {
      ...countryToUse,
      cities: exists
        ? countryToUse.cities.map((c) => (c.id === picnicCity.id ? picnicCity : c))
        : [picnicCity, ...countryToUse.cities],
    };
    setActiveCountry(updatedCountry);
    setActiveCityId(picnicCity.id);
    setSelectedCityIds([picnicCity.id]);
    setActiveTab('places');
  }

  function handleUseLiveLocation() {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLiveCoords({ lat, lng });
        try {
          const r = await fetch(`/api/proxy/reverse-geocode?lat=${lat}&lng=${lng}`);
          const data = await r.json();
          const label = data?.label || 'Your Location';
          setOriginPlace(label);
          let matchedCountry: CountryData | null = activeCountry;
          if (data?.country) {
            const cName = String(data.country).trim();
            matchedCountry =
              CURATED_COUNTRIES.find((c) => c.name.toLowerCase() === cName.toLowerCase()) ||
              generateDynamicCountry(cName, [lat, lng], [[lat - 2, lng - 2], [lat + 2, lng + 2]]);
          }
          await loadPicnicSpotsForCoords(label, lat, lng, matchedCountry);
        } catch {
          setGpsError('Could not look up your location. Type your city instead.');
        } finally {
          setLocatingUser(false);
        }
      },
      (err) => {
        setLocatingUser(false);
        setGpsError(
          err.code === 1
            ? 'Location permission denied. Type your starting city below.'
            : 'Could not detect GPS location. Type your starting city instead.'
        );
      },
      { timeout: 8000 }
    );
  }

  function handleSelectCountry(country: CountryData) {
    setActiveCountry(country);
    if (!originEdited) {
      const firstCity = country.cities[0]?.name || country.name;
      setOriginPlace(country.code === 'IN' ? 'Faridabad' : firstCity);
    }
    if (currentUser) {
      const isNative =
        country.name.trim().toLowerCase() === currentUser.nativeCountry.trim().toLowerCase();
      setVisitorType(isNative ? 'native' : 'foreigner');
    }
    if (country.localCurrency in CURRENCY_RATES) {
      const nextCurr = country.localCurrency as CurrencyCode;
      if (nextCurr !== currency) {
        const currentUsd = totalBudget / CURRENCY_RATES[currency].perUsd;
        setCurrency(nextCurr);
        setTotalBudget(Math.max(50, Math.round((currentUsd * CURRENCY_RATES[nextCurr].perUsd) / 50) * 50));
      }
    }
    setSelectedCityIds([]);
    setActiveCityId('');
    setFocusedStateCities(null);
    setSelectedStateName(null);
    setStateMarkers([]);
    setIncludedPlaceIds([]);
    setAddedRestaurants({});
    setSelectedHotelByCity({});
    setHighlightedPlaceId(null);
    if (activeTab === 'places' || activeTab === 'route') {
      setActiveTab('cities');
    }
  }

  function handleToggleInterest(id: InterestCategory) {
    setInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleToggleCity(cityId: string) {
    setSelectedCityIds((prev) => {
      if (prev.includes(cityId)) {
        const next = prev.filter((id) => id !== cityId);
        if (activeCityId === cityId) setActiveCityId(next[0] || '');
        return next;
      }
      const maxCities = tripMode === 'country' ? 8 : 3;
      if (prev.length >= maxCities) return prev;
      if (prev.length === 0) setActiveCityId(cityId);
      return [...prev, cityId];
    });
  }

  function handleTogglePlace(id: string) {
    setHighlightedPlaceId(id);
    setIncludedPlaceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleSelectAllPlaces() {
    const ids = activeCityPlaces.map((p) => p.id);
    setIncludedPlaceIds((prev) => Array.from(new Set([...prev, ...ids])));
  }

  function handleClearPlaces() {
    const ids = new Set(activeCityPlaces.map((p) => p.id));
    setIncludedPlaceIds((prev) => prev.filter((id) => !ids.has(id)));
  }

  function handleToggleRestaurant(placeId: string, restaurant: Restaurant) {
    setAddedRestaurants((prev) => {
      const current = prev[placeId] || [];
      const exists = current.some((r) => r.id === restaurant.id);
      return {
        ...prev,
        [placeId]: exists
          ? current.filter((r) => r.id !== restaurant.id)
          : [...current, restaurant],
      };
    });
  }

  const liveLocation = useMemo(() => {
    const coords = liveCoords || originCoords;
    return coords
      ? { lat: coords.lat, lng: coords.lng, label: originPlace || 'Live Location' }
      : null;
  }, [liveCoords, originCoords, originPlace]);

  const mapMode = activeTab === 'places' || activeTab === 'route' ? 'city' : 'country';

  if (sharedTripId) {
    return (
      <Suspense fallback={<div style={{ padding: 24, color: 'var(--text)' }}>Loading shared trip...</div>}>
        <SharedTripView
          tripId={sharedTripId}
          onExit={() => {
            setSharedTripId(null);
            window.history.replaceState({}, '', window.location.pathname);
          }}
        />
      </Suspense>
    );
  }

  if (!currentUser) {
    return (
      <AuthGate
        onAuthenticated={(user) => {
          setCurrentUser(user);
          try {
            localStorage.setItem('wayfarer_user', JSON.stringify(user));
          } catch {
            // ignore storage errors
          }
          const nativeMatch = CURATED_COUNTRIES.find(
            (c) => c.name.trim().toLowerCase() === user.nativeCountry.trim().toLowerCase()
          );
          if (nativeMatch) {
            handleSelectCountry(nativeMatch);
          } else if (activeCountry) {
            const isNative =
              activeCountry.name.trim().toLowerCase() === user.nativeCountry.trim().toLowerCase();
            setVisitorType(isNative ? 'native' : 'foreigner');
          }
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      {/* Desktop Top Glass Bar matching Option 2 (Refined Dark Glass) */}
      <div className="desktop-top-nav">
        <div className="brand-title" style={{ margin: 0 }}>
          <Compass size={20} color="#8ab4f8" />
          <span>Wayfarer Atlas</span>
        </div>

        <div className="top-mode-pill" role="tablist" aria-label="Journey mode">
          {(
            [
              { id: 'picnic', label: '1-Day Picnic' },
              { id: 'states', label: 'Explore State' },
              { id: 'country', label: '15–20d Tour' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={tripMode === opt.id}
              className={`top-mode-btn ${tripMode === opt.id ? 'active' : ''}`}
              onClick={() => {
                setTripMode(opt.id);
                if (opt.id === 'picnic') {
                  setDays(1);
                  if (activeTab === 'cities') setActiveTab('setup');
                  if (!activeCityId && picnicNearbyCities[0]) setActiveCityId(picnicNearbyCities[0].id);
                } else if (opt.id === 'states') {
                  setDays(6);
                  setSelectedCityIds([]);
                  setActiveCityId('');
                } else {
                  setDays(18);
                }
              }}
            >
              {tripMode === opt.id && <span className="mode-dot" />}
              {opt.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end', minWidth: 0 }}>
          {tripMode !== 'picnic' ? (
            <div style={{ width: 250 }}>
              <CountrySearch
                activeCountry={activeCountry}
                onSelectCountry={handleSelectCountry}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={handleUseLiveLocation}
              disabled={locatingUser}
              style={{
                background: 'var(--surface-subtle)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                color: '#bdc1c6',
                borderRadius: 999,
                padding: '6px 12px',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              📍 {originPlace || 'Live GPS'} {activeCountry ? `· ${activeCountry.flag}` : ''}
            </button>
          )}
          <span className="brand-badge" title={`${currentUser.gmail} (${currentUser.nativeCountry})`}>
            {currentUser.name.split(' ')[0]}
          </span>
          <button
            type="button"
            aria-label="Log out"
            title="Log out"
            onClick={async () => {
              try {
                localStorage.removeItem('wayfarer_user');
              } catch {
                // ignore
              }
              try {
                await fetch('/api/auth/logout', { method: 'POST' });
              } catch {
                // ignore
              }
              setActiveTab('setup');
              setCurrentUser(null);
            }}
            style={{
              border: '1px solid rgba(148,163,184,0.2)',
              background: 'transparent',
              color: '#9aa0a6',
              borderRadius: 999,
              padding: '5px 8px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <LogOut size={13} />
          </button>
        </div>
      </div>

      <aside className={`sidebar sheet-${sheetState}`}>
        <div
          className="android-sheet-handle"
          role="button"
          tabIndex={0}
          aria-label="Toggle planner sheet height"
          onClick={() =>
            setSheetState((s) => (s === 'half' ? 'full' : s === 'full' ? 'peek' : 'half'))
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setSheetState((s) => (s === 'half' ? 'full' : s === 'full' ? 'peek' : 'half'));
            }
          }}
        >
          <span style={{ fontSize: '0.72rem', color: '#9aa0a6', fontWeight: 600 }}>
            {sheetState === 'peek' ? 'Map View' : sheetState === 'full' ? 'Planner' : 'Split View'}
          </span>
          <div className="android-handle-bar" />
          <span
            style={{
              color: '#8ab4f8',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: '0.72rem',
              fontWeight: 600,
              background: 'rgba(56, 189, 248, 0.12)',
              padding: '4px 10px',
              borderRadius: 999,
            }}
          >
            {sheetState === 'peek' ? 'Planner' : sheetState === 'full' ? 'Map' : 'Expand'}
            {sheetState === 'full' ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </span>
        </div>

        <header className="sidebar-header">
          <div className="brand-row">
            <h1 className="brand-title" style={{ margin: 0, fontSize: '1.15rem' }}>
              <Compass size={20} color="#8ab4f8" />
              <span>Wayfarer Atlas</span>
            </h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="brand-badge" title={`${currentUser.gmail} (${currentUser.nativeCountry})`}>
                {currentUser.name.split(' ')[0]}
              </span>
              <button
                type="button"
                aria-label="Log out"
                title="Log out"
                onClick={async () => {
                  try {
                    localStorage.removeItem('wayfarer_user');
                  } catch {
                    // ignore
                  }
                  try {
                    await fetch('/api/auth/logout', { method: 'POST' });
                  } catch {
                    // ignore
                  }
                  setActiveTab('setup');
                  setCurrentUser(null);
                }}
                style={{
                  border: '1px solid rgba(148,163,184,0.2)',
                  background: 'transparent',
                  color: '#9aa0a6',
                  borderRadius: 999,
                  padding: '4px 7px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                <LogOut size={13} />
              </button>
            </div>
          </div>
          {tripMode !== 'picnic' ? (
            <CountrySearch
              activeCountry={activeCountry}
              onSelectCountry={handleSelectCountry}
            />
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '7px 11px',
                borderRadius: 11,
                background: 'var(--surface-subtle)',
                border: '1px solid rgba(56, 189, 248, 0.28)',
                fontSize: '0.75rem',
                color: '#bdc1c6',
              }}
            >
              <span>
                📍 <strong style={{ color: 'var(--text)' }}>{originPlace || activeCountry?.name || 'Live Location'}</strong>
                {activeCountry ? ` · ${activeCountry.flag} ${activeCountry.name}` : ''}
              </span>
              <button
                type="button"
                onClick={handleUseLiveLocation}
                disabled={locatingUser}
                style={{
                  background: 'rgba(56, 189, 248, 0.16)',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  color: '#8ab4f8',
                  borderRadius: 999,
                  padding: '3px 9px',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {locatingUser ? 'Locating...' : 'Use Live GPS'}
              </button>
              {gpsError && (
                <div role="alert" style={{ width: '100%', fontSize: '0.72rem', color: '#f28b82', marginTop: 4 }}>
                  {gpsError}
                </div>
              )}
            </div>
          )}
        </header>

        <nav className="sidebar-tabs" aria-label="Trip planning steps">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'setup' ? 'active' : ''}`}
            onClick={() => setActiveTab('setup')}
          >
            <MapPinned size={12} /> Budget
          </button>
          {tripMode !== 'picnic' && (
            <button
              type="button"
              className={`tab-btn ${activeTab === 'cities' ? 'active' : ''}`}
              onClick={() => setActiveTab('cities')}
            >
              <Building2 size={12} /> {tripMode === 'states' ? 'States' : 'Cities'}
            </button>
          )}
          <button
            type="button"
            className={`tab-btn ${activeTab === 'places' ? 'active' : ''}`}
            onClick={() => setActiveTab('places')}
          >
            <ListOrdered size={12} /> Places
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'route' ? 'active' : ''}`}
            onClick={() => setActiveTab('route')}
          >
            <Route size={12} /> Route
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'ai' ? 'active' : ''}`}
            onClick={() => setActiveTab('ai')}
          >
            <Sparkles size={12} /> AI Chat
          </button>
        </nav>

        <div className="sidebar-scroll" ref={sidebarScrollRef}>
          {activeTab === 'setup' && (
            <BudgetAndInterests
              country={activeCountry}
              tripMode={tripMode}
              onTripModeChange={(nextMode) => {
                setTripMode(nextMode);
                if (nextMode === 'picnic') {
                  setDays(1);
                  if (!activeCityId && picnicNearbyCities[0]) setActiveCityId(picnicNearbyCities[0].id);
                } else if (nextMode === 'states') {
                  setDays(6);
                  setSelectedCityIds([]);
                  setActiveCityId('');
                } else {
                  setDays(18);
                }
              }}
              originPlace={originPlace}
              onOriginChange={(v) => {
                setOriginPlace(v);
                setLiveCoords(null);
                setOriginCoords(null);
                setOriginEdited(true);
              }}
              onUseLiveLocation={handleUseLiveLocation}
              locatingUser={locatingUser}
              friendsCount={friendsCount}
              onFriendsCountChange={setFriendsCount}
              picnicCityId={activeCity?.id || picnicNearbyCities[0]?.id || ''}
              onPicnicCityChange={(id) => {
                setActiveCityId(id);
                setSelectedCityIds([id]);
                const chosen = picnicNearbyCities.find((c) => c.id === id);
                if (chosen) {
                  setOriginCoords({ lat: chosen.lat, lng: chosen.lng });
                  void loadPicnicSpotsForCoords(chosen.name, chosen.lat, chosen.lng);
                }
              }}
              cities={tripMode === 'picnic' ? picnicNearbyCities : rankedCities}
              currency={currency}
              onCurrencyChange={setCurrency}
              visitorType={visitorType}
              onVisitorTypeChange={setVisitorType}
              totalBudget={totalBudget}
              onBudgetChange={setTotalBudget}
              days={days}
              onDaysChange={setDays}
              interests={interests}
              onToggleInterest={handleToggleInterest}
              vibes={vibes}
              onToggleVibe={(id) =>
                setVibes((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]))
              }
              startTime={startTime}
              onStartTimeChange={setStartTime}
              availableHours={availableHours}
              onAvailableHoursChange={setAvailableHours}
              onFindTopPlaces={() => {
                if (tripMode === 'picnic') {
                  const coords = liveCoords || originCoords;
                  if (coords) {
                    void loadPicnicSpotsForCoords(originPlace || 'Your Location', coords.lat, coords.lng);
                    return;
                  }
                  const fallbackTarget = activeCity || picnicNearbyCities[0];
                  if (originPlace.trim()) {
                    void fetch(`/api/proxy/geocode-place?q=${encodeURIComponent(originPlace.trim())}`)
                      .then((r) => (r.ok ? r.json() : null))
                      .then((geo) => {
                        if (geo?.found && typeof geo.lat === 'number' && typeof geo.lng === 'number') {
                          setOriginCoords({ lat: geo.lat, lng: geo.lng });
                          void loadPicnicSpotsForCoords(geo.label || originPlace, geo.lat, geo.lng);
                        } else if (fallbackTarget) {
                          void loadPicnicSpotsForCoords(fallbackTarget.name, fallbackTarget.lat, fallbackTarget.lng);
                        } else {
                          setActiveTab('places');
                        }
                      })
                      .catch(() => {
                        if (fallbackTarget) {
                          void loadPicnicSpotsForCoords(fallbackTarget.name, fallbackTarget.lat, fallbackTarget.lng);
                        } else {
                          setActiveTab('places');
                        }
                      });
                    return;
                  }
                  if (fallbackTarget) {
                    void loadPicnicSpotsForCoords(fallbackTarget.name, fallbackTarget.lat, fallbackTarget.lng);
                    return;
                  }
                  setActiveTab('places');
                } else {
                  setActiveTab('cities');
                }
              }}
            />
          )}

          {activeTab === 'cities' && (
            <CitiesSelector
              tripMode={tripMode}
              country={activeCountry}
              cities={rankedCities}
              selectedCityIds={selectedCityIds}
              interests={interests}
              onToggleCity={handleToggleCity}
              onExploreCities={() => setActiveTab('places')}
              onEnsureStateCities={(newCities) => {
                setActiveCountry((prev) => {
                  if (!prev) return prev;
                  const existingIds = new Set(prev.cities.map((c) => c.id));
                  const toAdd = newCities.filter((c) => !existingIds.has(c.id));
                  if (toAdd.length === 0) return prev;
                  return { ...prev, cities: [...prev.cities, ...toAdd] };
                });
              }}
              onFocusStateCities={setFocusedStateCities}
              selectedState={selectedStateName}
              onSelectStateChange={setSelectedStateName}
              onStateMarkersChange={setStateMarkers}
            />
          )}

          {activeTab === 'places' && (
            <PlacesList
              tripMode={tripMode}
              selectedCities={selectedCities}
              activeCity={activeCity}
              onSelectActiveCity={setActiveCityId}
              places={activeCityPlaces}
              firstRoutePlace={firstRoutePlace}
              currency={currency}
              visitorType={visitorType}
              dailyBudgetUsd={dailyBudgetUsd}
              interests={interests}
              selectedPlaceIds={selectedPlaceIds}
              onTogglePlace={handleTogglePlace}
              onSelectAllPlaces={handleSelectAllPlaces}
              onClearPlaces={handleClearPlaces}
              highlightedPlaceId={highlightedPlaceId}
              onHighlightPlace={setHighlightedPlaceId}
              addedRestaurants={addedRestaurants}
              onToggleRestaurant={handleToggleRestaurant}
              selectedHotelByCity={selectedHotelByCity}
              onSelectHotel={(cityId, hotel) =>
                setSelectedHotelByCity((prev) => ({ ...prev, [cityId]: hotel }))
              }
              onBuildRoute={() => setActiveTab('route')}
              onOpenStreetView={setStreetViewTarget}
            />
          )}

          {activeTab === 'route' && (
            <RouteBuilder
              tripMode={tripMode}
              originPlace={originPlace}
              friendsCount={friendsCount}
              country={activeCountry}
              selectedCities={selectedCities}
              activeCity={activeCity}
              activeHotel={activeHotel}
              onSelectActiveCity={setActiveCityId}
              route={
            activeDayFilter && days > 1
              ? {
                  ...activeCityRoute,
                  stops: activeCityRoute.stops.filter((s, idx) => {
                    if (s.kind !== 'place') return true;
                    const placeIdx = activeCityRoute.stops
                      .slice(0, idx + 1)
                      .filter((x) => x.kind === 'place').length - 1;
                    const cityDays = Math.max(1, Math.round(days / Math.max(1, selectedCities.length)));
                    const perDay = Math.max(
                      1,
                      Math.ceil(activeCityRoute.stops.filter((x) => x.kind === 'place').length / cityDays)
                    );
                    return Math.floor(placeIdx / perDay) + 1 === activeDayFilter;
                  }),
                }
              : activeCityRoute
          }
              mode={routeMode}
              onModeChange={setRouteMode}
              currency={currency}
              visitorType={visitorType}
              totalBudget={totalBudget}
              days={days}
              startTime={startTime}
              availableHours={availableHours}
              activeDayFilter={activeDayFilter}
              onSelectDayFilter={setActiveDayFilter}
              onOpenStreetView={setStreetViewTarget}
              onLoadTrip={(trip: SavedTripRecord) => {
                const p = trip.payload || {};
                const matchedCountry =
                  CURATED_COUNTRIES.find(
                    (c) => c.name.toLowerCase() === trip.countryName.toLowerCase()
                  ) || activeCountry;
                if (matchedCountry) {
                  setActiveCountry(matchedCountry);
                }
                if (p.tripMode) setTripMode(p.tripMode);
                if (p.originPlace) setOriginPlace(p.originPlace);
                if (typeof p.friendsCount === 'number') setFriendsCount(p.friendsCount);
                if (p.currency) setCurrency(p.currency);
                if (typeof p.totalBudget === 'number') setTotalBudget(p.totalBudget);
                if (typeof p.days === 'number') setDays(p.days);
                if (p.mode) setRouteMode(p.mode);
                if (Array.isArray(p.selectedCityIds) && p.selectedCityIds.length > 0) {
                  setSelectedCityIds(p.selectedCityIds);
                } else if (p.activeCityId) {
                  setSelectedCityIds([p.activeCityId]);
                }
                if (p.activeCityId) setActiveCityId(p.activeCityId);
                if (Array.isArray(p.includedPlaceIds)) {
                  setIncludedPlaceIds(p.includedPlaceIds);
                } else if (Array.isArray(p.stops)) {
                  setIncludedPlaceIds(p.stops.filter((s) => s.kind === 'place').map((s) => s.id));
                }
                setActiveDayFilter(null);
              }}
            />
          )}

          {activeTab === 'ai' && (
            <AIChatPanel
              activeCountry={activeCountry}
              currency={currency}
              totalBudget={totalBudget}
              days={days}
              onApplyPlan={(plan) => {
                setActiveCountry(plan.country);
                setTripMode(plan.days > 1 ? 'country' : 'picnic');
                setCurrency(plan.currency);
                setTotalBudget(plan.totalBudget);
                setDays(plan.days);
                setInterests(plan.interests);
                const cityIds = plan.selectedCities.map((c) => c.id);
                setSelectedCityIds(cityIds);
                setActiveCityId(cityIds[0] || '');
                setIncludedPlaceIds(plan.includedPlaceIds);
                setAddedRestaurants(plan.addedRestaurants);
                setSelectedHotelByCity(plan.hotelsByCity);
                setRouteMode(plan.routeMode);
                setVisitorType(plan.visitorType);
                setHighlightedPlaceId(null);
                setActiveDayFilter(null);
              }}
              onGoToRoute={() => setActiveTab('route')}
              onQuickAdjust={(action) => {
                if (action === '3hours') {
                  setAvailableHours(3);
                  setRouteMode('time');
                  setIncludedPlaceIds((prev) => (prev.length > 2 ? prev.slice(0, 2) : prev));
                  return 'Adjusted for a 3-hour window: switched to Shortest Time mode and trimmed your route to 2 stops.';
                }
                if (action === 'cut30') {
                  const nextBudget = Math.max(100, Math.round((totalBudget * 0.7) / 50) * 50);
                  setTotalBudget(nextBudget);
                  setRouteMode('budget');
                  return `Reduced budget by 30% to ${CURRENCY_RATES[currency].symbol}${nextBudget.toLocaleString()} and switched transit to Least Budget mode.`;
                }
                setVibes((prev) => Array.from(new Set([...prev, 'peaceful', 'solo'])));
                setInterests((prev) => Array.from(new Set([...prev, 'nature', 'hidden'])));
                return 'Enabled Peaceful & Solo/Introvert vibes — quiet parks, lakes, and hidden gems are now ranked at the top of Places.';
              }}
            />
          )}
        </div>
      </aside>

      <main>
        <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>Loading map...</div>}>
        <LiveMap
          country={activeCountry}
          mode={mapMode}
          mapStage={
            activeTab === 'places' || activeTab === 'route'
              ? 'city-places'
              : activeTab === 'cities' && tripMode === 'states' && !selectedStateName
                ? 'states-labels'
                : activeTab === 'cities' && ((tripMode === 'states' && selectedStateName) || tripMode === 'country')
                  ? 'state-places'
                  : 'country-label'
          }
          stateMarkers={stateMarkers}
          onSelectStateMarker={(stName) => {
            setSelectedStateName(stName);
            setActiveTab('cities');
          }}
          cities={
            tripMode === 'picnic'
              ? picnicNearbyCities
              : tripMode === 'states' && focusedStateCities && focusedStateCities.length > 0
                ? focusedStateCities
                : activeCountry?.cities || rankedCities
          }
          focusOnSelection={Boolean(focusedStateCities && focusedStateCities.length > 0)}
          liveLocation={liveLocation}
          onLocateMe={handleUseLiveLocation}
          selectedCityIds={selectedCityIds}
          activeCity={activeCity}
          places={activeCityPlaces}
          visitorType={visitorType}
          selectedHotel={activeHotel}
          route={
            activeDayFilter && days > 1
              ? {
                  ...activeCityRoute,
                  stops: activeCityRoute.stops.filter((s, idx) => {
                    if (s.kind !== 'place') return true;
                    const placeIdx = activeCityRoute.stops
                      .slice(0, idx + 1)
                      .filter((x) => x.kind === 'place').length - 1;
                    const cityDays = Math.max(1, Math.round(days / Math.max(1, selectedCities.length)));
                    const perDay = Math.max(
                      1,
                      Math.ceil(activeCityRoute.stops.filter((x) => x.kind === 'place').length / cityDays)
                    );
                    return Math.floor(placeIdx / perDay) + 1 === activeDayFilter;
                  }),
                }
              : activeCityRoute
          }
          showRouteLines={activeTab === 'route'}
          highlightedPlaceId={highlightedPlaceId}
          onSelectCityMarker={(cityId) => {
            handleToggleCity(cityId);
          }}
          onSelectPlaceMarker={(id) => {
            setHighlightedPlaceId(id);
            setActiveTab('places');
            setSheetState('half');
          }}
        />
        </Suspense>
      </main>

      {/* Android Material 3 Bottom Navigation Bar */}
      <nav className="android-bottom-nav" aria-label="Mobile trip navigation">
        {(
          [
            { id: 'setup', label: 'Budget', icon: <MapPinned size={18} /> },
            ...(tripMode !== 'picnic'
              ? [{ id: 'cities' as const, label: tripMode === 'states' ? 'States' : 'Cities', icon: <Building2 size={18} /> }]
              : []),
            { id: 'places', label: 'Places', icon: <ListOrdered size={18} /> },
            { id: 'route', label: 'Route', icon: <Route size={18} /> },
            { id: 'ai', label: 'AI', icon: <Sparkles size={18} /> },
          ] as { id: ActiveTab; label: string; icon: React.ReactNode }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`android-nav-btn ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(item.id);
              if (sheetState === 'peek') setSheetState('half');
            }}
          >
            <span className="android-nav-pill">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {streetViewTarget && (
        <Suspense fallback={null}>
          <StreetViewModal
            target={streetViewTarget}
            onClose={() => setStreetViewTarget(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
