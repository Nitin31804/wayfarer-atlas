import { useState } from 'react';
import { BedDouble, Bus, CheckSquare, Clock, Eye, ExternalLink, MapPin, Navigation, Square, Star, TrainFront, Utensils } from 'lucide-react';
import type { CityData, CurrencyCode, Hotel, InterestCategory, Place, Restaurant, TripMode, VisitorType } from '../types/travel';
import { getHotelPhoto, getPlacePhoto, getRestaurantPhoto } from '../utils/photos';
import { formatCurrency, getEffectiveEntryCostUsd, haversineKm, rankCityHotels } from '../utils/routeOptimizer';
import { LivePhoto } from './LivePhoto';

const VIBE_LABELS: Record<InterestCategory, string> = {
  culture: 'History',
  nature: 'Experience',
  food: 'Food',
  adventure: 'Fun',
  beaches: 'Experience',
  art: 'Experience',
  nightlife: 'Fun',
  hidden: 'Experience',
};

interface PlacesListProps {
  tripMode: TripMode;
  selectedCities: CityData[];
  activeCity: CityData | null;
  onSelectActiveCity: (cityId: string) => void;
  places: Place[];
  firstRoutePlace: { name: string; lat: number; lng: number } | null;
  currency: CurrencyCode;
  visitorType: VisitorType;
  dailyBudgetUsd: number;
  interests: InterestCategory[];
  selectedPlaceIds: string[];
  onTogglePlace: (id: string) => void;
  onSelectAllPlaces: () => void;
  onClearPlaces: () => void;
  highlightedPlaceId: string | null;
  onHighlightPlace: (id: string | null) => void;
  addedRestaurants: Record<string, Restaurant[]>;
  onToggleRestaurant: (placeId: string, restaurant: Restaurant) => void;
  selectedHotelByCity: Record<string, Hotel>;
  onSelectHotel: (cityId: string, hotel: Hotel) => void;
  onBuildRoute: () => void;
  onOpenStreetView: (target: { name: string; lat: number; lng: number }) => void;
}

export function PlacesList({
  tripMode,
  selectedCities,
  activeCity,
  onSelectActiveCity,
  places,
  firstRoutePlace,
  currency,
  visitorType,
  dailyBudgetUsd,
  interests,
  selectedPlaceIds,
  onTogglePlace,
  onSelectAllPlaces,
  onClearPlaces,
  highlightedPlaceId,
  onHighlightPlace,
  addedRestaurants,
  onToggleRestaurant,
  selectedHotelByCity,
  onSelectHotel,
  onBuildRoute,
  onOpenStreetView,
}: PlacesListProps) {
  const [openDiningIds, setOpenDiningIds] = useState<Record<string, boolean>>({});

  function fmtCost(usd: number) {
    return formatCurrency(usd, currency, true);
  }

  if (!activeCity || selectedCities.length === 0) {
    return (
      <div className="section-card" style={{ textAlign: 'center', color: '#4b5550' }}>
        Select {tripMode === 'states' ? 'a state & city' : '2+ places'} from the {tripMode === 'states' ? 'States' : 'Cities'} tab first.
      </div>
    );
  }

  const rankedHotels = rankCityHotels(activeCity.hotels, dailyBudgetUsd, firstRoutePlace);
  const chosenHotel = selectedHotelByCity[activeCity.id];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {selectedCities.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip ${activeCity.id === c.id ? 'selected' : ''}`}
              onClick={() => onSelectActiveCity(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="primary-btn places-top-build-btn"
          style={{ width: 'auto', padding: '9px 16px', fontSize: '0.82rem' }}
          onClick={onBuildRoute}
          disabled={selectedPlaceIds.length === 0}
        >
          <Navigation size={14} />
          Build {activeCity.name} Route ({selectedPlaceIds.length})
        </button>
      </div>

      {/* Horizontal Photo Hotel Spotlight (Hidden in 1-Day Picnic mode) */}
      {tripMode !== 'picnic' && (
        <div style={{ marginBottom: 16 }}>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <BedDouble size={14} /> Best Hotels Near Stop #1{firstRoutePlace ? ` (${firstRoutePlace.name})` : ''}
          </h2>
          <div className="hotel-carousel">
            {rankedHotels.map((hotel, i) => {
              const isChosen = chosenHotel?.id === hotel.id;
              const ribbon = i === 0 ? 'Best Near #1' : hotel.rating >= 4.8 ? 'Top Rated' : 'Great Value';
              const distFromFirst = firstRoutePlace
                ? haversineKm(hotel.lat, hotel.lng, firstRoutePlace.lat, firstRoutePlace.lng)
                : null;
              return (
                <div
                  key={hotel.id}
                  className={`hotel-spot-card ${isChosen ? 'selected' : ''}`}
                >
                  <div className="photo-media" style={{ height: 104 }}>
                    <LivePhoto
                      query={`${hotel.name} ${activeCity.name} hotel`}
                      fallbackSrc={getHotelPhoto(i)}
                      alt={hotel.name}
                    />
                    <div className="photo-overlay" style={{ padding: '8px 10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: 'rgba(67, 56, 202, 0.9)',
                            color: 'white',
                          }}
                        >
                          {ribbon}
                        </span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            background: 'rgba(15, 23, 42, 0.8)',
                            padding: '2px 7px',
                            borderRadius: 999,
                            color: '#fde047',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <Star size={10} fill="#fde047" /> {hotel.rating}
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'white' }}>
                        {hotel.name}
                      </div>
                    </div>
                  </div>
                  <div style={{ padding: '10px' }}>
                    <div style={{ fontSize: '0.72rem', color: '#4b5550', marginBottom: 8 }}>
                      {hotel.area}
                      {distFromFirst !== null && (
                        <span style={{ color: '#1a73e8', fontWeight: 600 }}>
                          {' '}· {distFromFirst.toFixed(1)} km to #1
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span className="mono" style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text)' }}>
                        ~{fmtCost(hotel.pricePerNightUsd)}/nt
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <a
                          href={`https://www.google.com/travel/hotels?q=${encodeURIComponent(`${hotel.name} ${activeCity.name}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Check live hotel rates"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            fontSize: '0.68rem',
                            color: '#4b5550',
                            textDecoration: 'none',
                            padding: '4px 6px',
                            borderRadius: 6,
                            border: '1px solid rgba(148,163,184,0.2)',
                          }}
                        >
                          Live <ExternalLink size={10} />
                        </a>
                        <button
                          type="button"
                          onClick={() => onSelectHotel(activeCity.id, hotel)}
                          style={{
                            border: '1px solid #818cf8',
                            background: isChosen ? '#6366f1' : 'transparent',
                            color: isChosen ? 'white' : '#a5b4fc',
                            borderRadius: 8,
                            padding: '6px 10px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            cursor: 'pointer',
                          }}
                        >
                          {isChosen ? 'Picked ✓' : 'Pick Stay'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top 10 Places Photo Grid */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h2 className="serif" style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text)' }}>
          Top {places.length} Places in {activeCity.name}
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: '0.75rem', color: '#4b5550', fontWeight: 600 }}>
            {selectedPlaceIds.length} in route
          </span>
          <button
            type="button"
            className="chip"
            style={{ padding: '4px 9px', fontSize: '0.7rem' }}
            onClick={selectedPlaceIds.length === places.length ? onClearPlaces : onSelectAllPlaces}
          >
            {selectedPlaceIds.length === places.length ? 'Clear All' : 'Select All'}
          </button>
        </div>
      </div>

      {selectedPlaceIds.length === 0 && (
        <div
          style={{
            marginBottom: 10,
            padding: '9px 12px',
            borderRadius: 10,
            background: 'rgba(26, 115, 232, 0.1)',
            border: '1px solid rgba(26, 115, 232, 0.25)',
            fontSize: '0.76rem',
            color: '#7c2d12',
          }}
        >
          Tap the checkbox on the places you want to visit (or click <strong>Select All</strong>) to build your route.
        </div>
      )}

      <div className="photo-grid" style={{ paddingBottom: 68 }}>
        {places.map((place, index) => {
          const isSelected = selectedPlaceIds.includes(place.id);
          const isHighlighted = highlightedPlaceId === place.id;
          const addedMeals = addedRestaurants[place.id] || [];
          const matchedCats = place.categories.filter((c) => interests.includes(c));

          return (
            <article
              key={place.id}
              className={`photo-card ${isHighlighted ? 'highlighted' : ''}`}
              onClick={() => onHighlightPlace(place.id)}
              onMouseEnter={() => onHighlightPlace(place.id)}
            >
              <div className="photo-media" style={{ height: 118 }}>
                <LivePhoto
                  query={`${place.name} ${place.city.replace(/^\d+(\.\d+)?\s*km from\s*/i, '')}`}
                  fallbackSrc={getPlacePhoto(place.categories, index)}
                  alt={place.name}
                />
                <div className="photo-overlay">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="rank-badge">{index + 1}</div>
                    <button
                      type="button"
                      aria-label={isSelected ? `Remove ${place.name} from route` : `Include ${place.name} in route`}
                      onClick={() => onTogglePlace(place.id)}
                      style={{
                        border: 'none',
                        background: 'rgba(255, 255, 255, 0.94)',
                        borderRadius: 8,
                        cursor: 'pointer',
                        padding: 4,
                        color: isSelected ? '#1a73e8' : '#1f2421',
                      }}
                    >
                      {isSelected ? <CheckSquare size={17} /> : <Square size={17} />}
                    </button>
                  </div>
                  <strong style={{ fontSize: '0.92rem', color: 'white' }}>{place.name}</strong>
                </div>
              </div>

              <div className="photo-body">
                <div>
                  <div style={{ fontSize: '0.73rem', color: '#4b5550', display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <MapPin size={11} /> {place.city}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Clock size={11} /> ~{place.visitHours}h
                    </span>
                    <span className="mono" style={{ color: '#1b5e3f', fontWeight: 700, marginLeft: 'auto' }}>
                      {fmtCost(getEffectiveEntryCostUsd(place, visitorType))}
                    </span>
                  </div>

                  <p style={{ fontSize: '0.78rem', color: '#3f4843', margin: '0 0 8px' }}>
                    {place.description}
                  </p>

                  {place.metroLine && (
                    <div
                      style={{
                        fontSize: '0.72rem',
                        color: '#1967d2',
                        background: 'rgba(56, 189, 248, 0.1)',
                        border: '1px solid rgba(56, 189, 248, 0.22)',
                        borderRadius: 8,
                        padding: '4px 8px',
                        marginBottom: 8,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <TrainFront size={12} />
                      <span>Nearest Metro: {place.metroLine}</span>
                    </div>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                    {Array.from(new Set(place.categories.map((c) => VIBE_LABELS[c]))).map((vibe) => (
                      <span
                        key={vibe}
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: 'rgba(56, 189, 248, 0.16)',
                          color: '#1967d2',
                        }}
                      >
                        {vibe}
                      </span>
                    ))}
                    {matchedCats.length > 0 && (
                      <span style={{ fontSize: '0.66rem', color: '#1b5e3f', fontWeight: 600 }}>
                        ✓ Match
                      </span>
                    )}
                    <span
                      title={place.isLiveOsm ? 'Verified from OpenStreetMap' : 'Estimated catalog data'}
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: 999,
                        background: place.isLiveOsm ? 'rgba(16, 185, 129, 0.14)' : 'rgba(148, 163, 184, 0.14)',
                        color: place.isLiveOsm ? '#1b4d38' : '#4b5550',
                        border: `1px solid ${place.isLiveOsm ? 'rgba(16, 185, 129, 0.3)' : 'rgba(148, 163, 184, 0.22)'}`,
                      }}
                    >
                      {place.isLiveOsm ? 'Live OSM' : 'Est.'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenStreetView({ name: place.name, lat: place.lat, lng: place.lng });
                      }}
                      style={{
                        marginLeft: 'auto',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        borderRadius: 999,
                        background: 'rgba(14, 165, 233, 0.16)',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        color: '#1967d2',
                        fontSize: '0.67rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      <Eye size={11} /> Street View
                    </button>
                    <span
                      className={`mode-badge ${place.hasMetro ? 'metro' : 'bus'}`}
                    >
                      {place.hasMetro ? <TrainFront size={11} /> : <Bus size={11} />}
                      {place.hasMetro ? 'Metro' : 'Bus'}
                    </span>
                  </div>
                </div>

                <details
                  className="restaurant-accordion"
                  onToggle={(e) => {
                    const isOpen = e.currentTarget.open;
                    setOpenDiningIds((prev) => ({ ...prev, [place.id]: isOpen }));
                  }}
                >
                  <summary>
                    <Utensils size={12} />
                    Nearby Dining ({place.restaurants.length})
                    {addedMeals.length > 0 && (
                      <span style={{ marginLeft: 'auto', fontSize: '0.7rem', color: '#1b5e3f' }}>
                        {addedMeals.length} added
                      </span>
                    )}
                  </summary>
                  <div>
                    {openDiningIds[place.id] &&
                      place.restaurants.map((rest, rIdx) => {
                      const isAdded = addedMeals.some((m) => m.id === rest.id);
                      return (
                        <div key={rest.id} className="restaurant-item">
                          <LivePhoto
                            query={`${rest.name} ${rest.cuisine}`}
                            fallbackSrc={getRestaurantPhoto(rIdx)}
                            alt={rest.name}
                            style={{ width: 42, height: 42, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--text)' }}>
                              {rest.name}{' '}
                              <span style={{ color: '#92400e', fontSize: '0.72rem' }}>★ {rest.rating}</span>
                            </div>
                            <div style={{ fontSize: '0.7rem', color: '#4b5550' }}>
                              {rest.walkMinutes}m walk · ~{fmtCost(rest.avgMealUsd)}
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`meal-btn ${isAdded ? 'added' : ''}`}
                            onClick={() => onToggleRestaurant(place.id, rest)}
                          >
                            {isAdded ? '✓' : '+ Meal'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </details>
              </div>
            </article>
          );
        })}
      </div>

      {selectedPlaceIds.length > 0 && (
        <div
          style={{
            position: 'sticky',
            bottom: 0,
            paddingTop: 10,
            paddingBottom: 4,
            background: 'linear-gradient(to top, rgba(11, 17, 32, 0.98) 70%, transparent)',
          }}
        >
          <button type="button" className="primary-btn" onClick={onBuildRoute}>
            Build Route ({selectedPlaceIds.length} {selectedPlaceIds.length === 1 ? 'Place' : 'Places'})
          </button>
        </div>
      )}
    </div>
  );
}
