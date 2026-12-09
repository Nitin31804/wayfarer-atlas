import { useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import type { CountryData } from '../types/travel';
import { CURATED_COUNTRIES, generateDynamicCountry } from '../data/countries';
import { discoverRealCitiesForCountry } from '../utils/liveDiscovery';

interface CountrySearchProps {
  activeCountry: CountryData | null;
  onSelectCountry: (country: CountryData) => void;
}

export function CountrySearch({ activeCountry, onSelectCountry }: CountrySearchProps) {
  const [query, setQuery] = useState(activeCountry?.name ?? '');
  const [prevCountryName, setPrevCountryName] = useState(activeCountry?.name);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (activeCountry?.name && activeCountry.name !== prevCountryName) {
    setPrevCountryName(activeCountry.name);
    setQuery(activeCountry.name);
    setErrorMsg(null);
  }

  const filtered = CURATED_COUNTRIES.filter((c) =>
    c.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  async function handleSearchSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setErrorMsg(null);

    const exactCurated = CURATED_COUNTRIES.find(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exactCurated) {
      onSelectCountry(exactCurated);
      setIsOpen(false);
      return;
    }

    // Live geocode any country worldwide via cached backend proxy
    setLoading(true);
    try {
      const res = await fetch(
        `/api/proxy/geocode?country=${encodeURIComponent(trimmed)}`
      );
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const item = data[0];
        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        const bb = item.boundingbox as [string, string, string, string] | undefined;
        const bounds: [[number, number], [number, number]] = bb
          ? [
              [parseFloat(bb[0]), parseFloat(bb[2])],
              [parseFloat(bb[1]), parseFloat(bb[3])],
            ]
          : [
              [lat - 2, lng - 2],
              [lat + 2, lng + 2],
            ];
        const rawName = item.display_name.split(',')[0].trim();
        const displayName = /^[a-zA-Z\s-]+$/.test(rawName)
          ? rawName
          : trimmed.replace(/\b\w/g, (c) => c.toUpperCase());
        const baseCountry = generateDynamicCountry(displayName, [lat, lng], bounds);
        onSelectCountry(baseCountry);
        setQuery(displayName);
        setIsOpen(false);
        void discoverRealCitiesForCountry(displayName, baseCountry).then((enrichedCountry) => {
          if (enrichedCountry !== baseCountry) {
            onSelectCountry(enrichedCountry);
          }
        });
      } else {
        setErrorMsg(`Could not find country "${trimmed}". Try Japan, Italy, France, or another country.`);
      }
    } catch {
      setErrorMsg('Network lookup unavailable. Pick a featured country below.');
    } finally {
      setLoading(false);
    }
  }

  // IME-safe Enter-to-submit handler (with Safari keyCode 229 fallback)
  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setIsOpen(false);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.nativeEvent.isComposing || event.keyCode === 229) {
        return;
      }
      void handleSearchSubmit();
    }
  }

  return (
    <div className="search-wrap">
      <form className="search-form" onSubmit={handleSearchSubmit}>
        <label htmlFor="country-search-input" className="visually-hidden">
          Search for a country
        </label>
        <Search size={17} color="#64748b" aria-hidden="true" />
        <input
          id="country-search-input"
          className="search-input"
          type="text"
          value={query}
          placeholder="Search any country (e.g. Japan, Italy, Brazil)..."
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setErrorMsg(null);
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
        />
        <button type="submit" className="search-submit" disabled={loading}>
          {loading ? <Loader2 size={14} className="spin" /> : 'Explore'}
        </button>
      </form>

      {isOpen && filtered.length > 0 && (
        <div className="search-dropdown" role="listbox" aria-label="Matching countries">
          {filtered.map((country) => (
            <button
              key={country.code}
              type="button"
              className="search-option"
              onClick={() => {
                setQuery(country.name);
                onSelectCountry(country);
                setIsOpen(false);
              }}
            >
              <span>
                {country.flag} <strong>{country.name}</strong>
              </span>
              <span className="mono" style={{ fontSize: '0.74rem', color: '#4b5550' }}>
                {country.hasMetroSystem ? 'Metro + Bus' : 'Local Bus'}
              </span>
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <p role="alert" style={{ color: '#b91c1c', fontSize: '0.76rem', margin: '6px 0 0' }}>{errorMsg}</p>
      )}
    </div>
  );
}
