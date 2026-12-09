import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bus, CheckCircle2, Circle, MapPinned, Search, Sparkles, TrainFront } from 'lucide-react';
import { makeStandardCity } from '../data/countries';
import { COUNTRY_STATES_CATALOG } from '../data/statesCatalog';
import type { CityData, CountryData, InterestCategory, TripMode } from '../types/travel';
import { getCityPhoto } from '../utils/photos';
import { LivePhoto } from './LivePhoto';

const STATE_BY_CITY_ID: Record<string, string> = {
  'in-delhi': 'Delhi NCR',
  'in-jaipur': 'Rajasthan',
  'in-udaipur': 'Rajasthan',
  'in-agra': 'Uttar Pradesh',
  'in-varanasi': 'Uttar Pradesh',
  'in-mumbai': 'Maharashtra',
  'in-goa': 'Goa',
  'in-rishikesh': 'Uttarakhand',
  'in-kochi': 'Kerala',
  'in-bengaluru': 'Karnataka',
  'jp-tokyo': 'Kanto',
  'jp-yokohama': 'Kanto',
  'jp-nikko': 'Kanto',
  'jp-kamakura': 'Kanto',
  'jp-hakone': 'Kanto',
  'jp-kyoto': 'Kansai',
  'jp-osaka': 'Kansai',
  'jp-nara': 'Kansai',
  'jp-hiroshima': 'Chugoku',
  'jp-sapporo': 'Hokkaido',
  'fr-paris': 'Île-de-France',
  'fr-nice': 'Provence-Alpes-Côte d’Azur',
  'fr-marseille': 'Provence-Alpes-Côte d’Azur',
  'fr-lyon': 'Auvergne-Rhône-Alpes',
  'fr-chamonix': 'Auvergne-Rhône-Alpes',
  'fr-annecy': 'Auvergne-Rhône-Alpes',
  'fr-bordeaux': 'Nouvelle-Aquitaine',
  'fr-strasbourg': 'Grand Est',
  'fr-colmar': 'Grand Est',
  'fr-montpellier': 'Occitanie',
};

function getCityState(city: CityData): string {
  return STATE_BY_CITY_ID[city.id] || `${city.name} Region`;
}

interface CitiesSelectorProps {
  tripMode: TripMode;
  country: CountryData | null;
  cities: CityData[];
  selectedCityIds: string[];
  interests: InterestCategory[];
  onToggleCity: (cityId: string) => void;
  onExploreCities: () => void;
  onEnsureStateCities?: (newCities: CityData[]) => void;
  onFocusStateCities?: (stateCities: CityData[] | null) => void;
  selectedState?: string | null;
  onSelectStateChange?: (stateName: string | null) => void;
  onStateMarkersChange?: (markers: { stateName: string; lat: number; lng: number }[]) => void;
}

export function CitiesSelector({
  tripMode,
  country,
  cities,
  selectedCityIds,
  interests,
  onToggleCity,
  onExploreCities,
  onEnsureStateCities,
  onFocusStateCities,
  selectedState: controlledState,
  onSelectStateChange,
  onStateMarkersChange,
}: CitiesSelectorProps) {
  const [internalState, setInternalState] = useState<string | null>(null);
  const selectedState = controlledState !== undefined ? controlledState : internalState;
  const setSelectedState = (val: string | null) => {
    setInternalState(val);
    onSelectStateChange?.(val);
  };
  const [stateFilter, setStateFilter] = useState('');
  const [remoteStates, setRemoteStates] = useState<{ stateName: string; lat: number; lng: number }[]>([]);
  const resetKey = `${country?.name ?? ''}|${country?.code ?? ''}|${tripMode}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setInternalState(null);
    setStateFilter('');
    setRemoteStates([]);
  }

  useEffect(() => {
    onSelectStateChange?.(null);
    onFocusStateCities?.(null);
  }, [resetKey, onSelectStateChange, onFocusStateCities]);

  const normalizedCountryKey = country
    ? country.name === 'Россия'
      ? 'Russia'
      : Object.keys(COUNTRY_STATES_CATALOG).find(
          (k) => k.toLowerCase() === country.name.trim().toLowerCase()
        )
    : undefined;
  const catalogStates = normalizedCountryKey ? COUNTRY_STATES_CATALOG[normalizedCountryKey] : undefined;

  useEffect(() => {
    if (!country || tripMode !== 'states') return;
    if (catalogStates) return;
    let cancelled = false;
    fetch(`/api/proxy/discover-states?country=${encodeURIComponent(country.name)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data?.states)) {
          setRemoteStates(data.states);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [country, tripMode, catalogStates]);

  const stateGroups = useMemo(() => {
    const map = new Map<string, CityData[]>();

    // 1. Seed with full country states catalog (e.g., all 28 Indian states + UTs, Russia regions, etc.)
    const catalog = catalogStates;
    if (catalog && country) {
      for (const st of catalog) {
        const synthesized = st.cities.map((sc) => {
          const existing =
            country.cities.find((c) => c.id === sc.id) ||
            cities.find((c) => c.id === sc.id);
          return (
            existing ||
            makeStandardCity(
              sc.id,
              sc.name,
              sc.tagline,
              sc.categories,
              sc.lat,
              sc.lng,
              sc.hasMetro,
              country.name
            )
          );
        });
        map.set(st.stateName, synthesized);
      }
    }

    // 2. Add any remote Overpass-discovered states for countries not in the catalog
    if (!catalog && country && remoteStates.length > 0) {
      for (const rs of remoteStates) {
        const id = `state-${country.code.toLowerCase()}-${rs.stateName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
        const existing = country.cities.find((c) => c.id === id);
        map.set(rs.stateName, [
          existing ||
            makeStandardCity(
              id,
              rs.stateName,
              `Explore ${rs.stateName}, ${country.name}`,
              ['culture', 'nature', 'food'],
              rs.lat,
              rs.lng,
              false,
              country.name
            ),
        ]);
      }
    }

    // 3. Fallback: group existing cities by state if neither catalog nor remoteStates populated
    if (map.size === 0) {
      for (const c of cities) {
        const st = getCityState(c);
        const list = map.get(st) || [];
        list.push(c);
        map.set(st, list);
      }
    }

    return Array.from(map.entries())
      .map(([stateName, stateCities]) => ({
        stateName,
        cities: stateCities,
      }))
      .sort((a, b) => a.stateName.localeCompare(b.stateName));
  }, [country, cities, remoteStates, catalogStates]);

  const allCountryPlaces = useMemo(() => {
    if (!country) return cities;
    const byId = new Map<string, CityData>();
    for (const c of country.cities) byId.set(c.id, c);
    for (const st of stateGroups) {
      for (const sc of st.cities) {
        if (!byId.has(sc.id)) byId.set(sc.id, sc);
      }
    }
    return Array.from(byId.values());
  }, [country, cities, stateGroups]);

  useEffect(() => {
    if (!onStateMarkersChange) return;
    const markers = stateGroups.map((g) => ({
      stateName: g.stateName,
      lat: g.cities[0]?.lat ?? country?.center[0] ?? 0,
      lng: g.cities[0]?.lng ?? country?.center[1] ?? 0,
    }));
    onStateMarkersChange(markers);
  }, [stateGroups, country?.center, onStateMarkersChange]);

  useEffect(() => {
    if (!selectedState) {
      onFocusStateCities?.(null);
      return;
    }
    const found = stateGroups.find((g) => g.stateName === selectedState);
    if (found) {
      if (country && onEnsureStateCities) {
        const missing = found.cities.filter((sc) => !country.cities.some((c) => c.id === sc.id));
        if (missing.length > 0) onEnsureStateCities(missing);
      }
      onFocusStateCities?.(found.cities);
    }
  }, [selectedState, stateGroups, country, onEnsureStateCities, onFocusStateCities]);

  function handleSelectState(stateName: string, stateCities: CityData[]) {
    if (country && onEnsureStateCities) {
      const missing = stateCities.filter((sc) => !country.cities.some((c) => c.id === sc.id));
      if (missing.length > 0) {
        onEnsureStateCities(missing);
      }
    }
    setSelectedState(stateName);
    onFocusStateCities?.(stateCities);
  }

  if (!country) {
    return (
      <div className="section-card" style={{ textAlign: 'center', color: '#4b5550' }}>
        Search a country above to see its states and cities.
      </div>
    );
  }

  // Explore Any State Mode: Step 1 (Pick State) -> Step 2 (Pick City in State) -> Places
  if (tripMode === 'states' && !selectedState) {
    const filteredStates = stateFilter.trim()
      ? stateGroups.filter(
          (g) =>
            g.stateName.toLowerCase().includes(stateFilter.trim().toLowerCase()) ||
            g.cities.some((c) => c.name.toLowerCase().includes(stateFilter.trim().toLowerCase()))
        )
      : stateGroups;

    return (
      <div>
        <div style={{ marginBottom: 10 }}>
          <h2 className="serif" style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text)' }}>
            All {stateGroups.length} States in {country.flag} {country.name}
          </h2>
          <p style={{ fontSize: '0.78rem', color: '#4b5550', margin: '3px 0 0' }}>
            Step 1: Pick any state first, then choose a city in that state to see its places to visit.
          </p>
        </div>

        {stateGroups.length > 8 && (
          <div style={{ position: 'relative', marginBottom: 12 }}>
            <Search
              size={14}
              color="#4b5550"
              style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              aria-label="Filter states"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              placeholder={`Search all ${stateGroups.length} states or cities...`}
              style={{
                width: '100%',
                padding: '9px 12px 9px 32px',
                borderRadius: 11,
                border: '1px solid rgba(148, 163, 184, 0.25)',
                background: 'var(--input-bg)',
                color: 'var(--text)',
                fontSize: '0.84rem',
              }}
            />
          </div>
        )}

        <div className="photo-grid">
          {filteredStates.map(({ stateName, cities: stateCities }, idx) => {
            const leadCity = stateCities[0];
            return (
              <button
                key={stateName}
                type="button"
                onClick={() => handleSelectState(stateName, stateCities)}
                className="photo-card"
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  padding: 0,
                }}
              >
                <div className="photo-media">
                  <LivePhoto
                    query={`${stateName} ${country.name} landscape`}
                    fallbackSrc={getCityPhoto(leadCity.name, idx)}
                    alt={stateName}
                  />
                  <div className="photo-overlay">
                    <span
                      style={{
                        alignSelf: 'flex-start',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: 999,
                        background: 'var(--surface-subtle)',
                        color: '#b84422',
                      }}
                    >
                      <MapPinned size={10} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                      {stateCities.length} {stateCities.length === 1 ? 'City' : 'Cities'}
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text)' }}>
                        {stateName}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#3f4843', marginTop: 2 }}>
                        {stateCities.map((c) => c.name).join(' · ')}
                      </div>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const activeStateGroup = stateGroups.find((g) => g.stateName === selectedState);
  const rawDisplayedCities =
    tripMode === 'states' && selectedState
      ? activeStateGroup?.cities || cities.filter((c) => getCityState(c) === selectedState)
      : tripMode === 'country'
        ? allCountryPlaces
        : cities;

  const sortedDisplayedCities = [...rawDisplayedCities].sort((a, b) => {
    const aScore = a.categories.filter((c) => interests.includes(c)).length;
    const bScore = b.categories.filter((c) => interests.includes(c)).length;
    if (bScore !== aScore) return bScore - aScore;
    return Number(b.hasMetro) - Number(a.hasMetro);
  });

  const displayedCities =
    tripMode === 'country' && stateFilter.trim()
      ? sortedDisplayedCities.filter(
          (c) =>
            c.name.toLowerCase().includes(stateFilter.trim().toLowerCase()) ||
            getCityState(c).toLowerCase().includes(stateFilter.trim().toLowerCase()) ||
            c.tagline.toLowerCase().includes(stateFilter.trim().toLowerCase())
        )
      : sortedDisplayedCities;

  const minCities = tripMode === 'states' ? 1 : 2;
  const maxCities = tripMode === 'country' ? 8 : tripMode === 'states' ? displayedCities.length : 3;

  return (
    <div>
      {tripMode === 'states' && selectedState && (
        <button
          type="button"
          className="chip"
          style={{ marginBottom: 10 }}
          onClick={() => {
            setSelectedState(null);
            onFocusStateCities?.(null);
          }}
        >
          <ArrowLeft size={13} /> All States in {country.name}
        </button>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 className="serif" style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text)' }}>
            {tripMode === 'states' && selectedState
              ? `Best Cities in ${selectedState}, ${country.flag} ${country.name}`
              : `All Best Places in ${country.flag} ${country.name}`}
          </h2>
          <p style={{ fontSize: '0.78rem', color: '#4b5550', margin: '3px 0 0' }}>
            {tripMode === 'states'
              ? `Ranked for your ${interests.length > 0 ? interests.join(', ') : 'exploration'} preferences — pick a city to view places.`
              : `15–20d Tour: ${sortedDisplayedCities.length} places across ${country.name} ranked for ${interests.length > 0 ? interests.join(', ') : 'all exploration styles'} — pick 2 to 8.`}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            className="mono"
            style={{
              fontSize: '0.76rem',
              fontWeight: 700,
              padding: '5px 11px',
              borderRadius: 999,
              background: selectedCityIds.length >= minCities ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
              color: selectedCityIds.length >= minCities ? '#1b4d38' : '#fcd34d',
              border: `1px solid ${selectedCityIds.length >= minCities ? 'rgba(16,185,129,0.4)' : 'rgba(245,158,11,0.4)'}`,
            }}
          >
            {selectedCityIds.length}/{maxCities} picked
          </span>
          <button
            type="button"
            className="primary-btn"
            style={{ width: 'auto', padding: '9px 16px', fontSize: '0.82rem' }}
            disabled={selectedCityIds.length < minCities}
            onClick={onExploreCities}
          >
            <Sparkles size={14} />
            {selectedCityIds.length < minCities
              ? tripMode === 'states'
                ? 'Pick a City'
                : 'Pick 2+ Places'
              : `Explore Places`}
          </button>
        </div>
      </div>

      {tripMode === 'country' && sortedDisplayedCities.length > 10 && (
        <div style={{ position: 'relative', marginBottom: 12 }}>
          <Search
            size={14}
            color="#4b5550"
            style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            aria-label="Filter best places in country"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            placeholder={`Search all ${sortedDisplayedCities.length} places across ${country.name}...`}
            style={{
              width: '100%',
              padding: '9px 12px 9px 32px',
              borderRadius: 11,
              border: '1px solid rgba(148, 163, 184, 0.25)',
              background: 'var(--input-bg)',
              color: 'var(--text)',
              fontSize: '0.84rem',
            }}
          />
        </div>
      )}

      <div className="photo-grid">
        {displayedCities.map((city, idx) => {
          const isSelected = selectedCityIds.includes(city.id);
          const disableAdd = !isSelected && selectedCityIds.length >= maxCities;
          const matched = city.categories.filter((c) => interests.includes(c));
          const topHotelRating = Math.max(...city.hotels.map((h) => h.rating));

          return (
            <button
              key={city.id}
              type="button"
              disabled={disableAdd}
              onClick={() => {
                if (country && onEnsureStateCities && !country.cities.some((c) => c.id === city.id)) {
                  onEnsureStateCities([city]);
                }
                onToggleCity(city.id);
              }}
              className={`photo-card ${isSelected ? 'highlighted' : ''}`}
              style={{
                textAlign: 'left',
                cursor: disableAdd ? 'not-allowed' : 'pointer',
                opacity: disableAdd ? 0.5 : 1,
                fontFamily: 'inherit',
                padding: 0,
              }}
            >
              <div className="photo-media">
                <LivePhoto
                  query={`${city.name} ${country.name} skyline`}
                  fallbackSrc={getCityPhoto(city.name, idx)}
                  alt={city.name}
                />
                <div className="photo-overlay">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: 999,
                        background: 'var(--surface-subtle)',
                        color: '#92400e',
                      }}
                    >
                      ★ {topHotelRating.toFixed(1)} Stays
                    </span>
                    {isSelected ? (
                      <CheckCircle2 size={22} color="#d95d39" fill="#ffffff" />
                    ) : (
                      <Circle size={22} color="rgba(255,255,255,0.8)" />
                    )}
                  </div>
                  <div>
                    <span style={{ fontSize: '0.68rem', color: idx === 0 && matched.length > 0 ? '#1b4d38' : '#3f4843', fontWeight: 700 }}>
                      {idx === 0 && matched.length > 0
                        ? `✨ BEST MATCH (${matched.length}/${interests.length})`
                        : matched.length > 0
                          ? `#${idx + 1} SUGGESTED (${matched.length} match)`
                          : `#${idx + 1} CITY`}
                    </span>
                    <div className="serif" style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text)' }}>
                      {city.name}
                    </div>
                  </div>
                </div>
              </div>

              <div className="photo-body">
                <p style={{ fontSize: '0.78rem', color: '#3f4843', margin: '0 0 8px' }}>
                  {city.tagline}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                  {matched.map((cat) => (
                    <span
                      key={cat}
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 600,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: 'rgba(56, 189, 248, 0.16)',
                        color: '#b84422',
                        textTransform: 'capitalize',
                      }}
                    >
                      {cat}
                    </span>
                  ))}
                  <span
                    className={`mode-badge ${city.hasMetro ? 'metro' : 'bus'}`}
                    style={{ marginLeft: 'auto' }}
                  >
                    {city.hasMetro ? <TrainFront size={11} /> : <Bus size={11} />}
                    {city.hasMetro ? 'Metro + Bus' : 'City Bus'}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
