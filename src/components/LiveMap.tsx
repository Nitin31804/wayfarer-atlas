import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Clock, CloudSun, LocateFixed } from 'lucide-react';
import type {
  CityData,
  CountryData,
  Hotel,
  MapLayerType,
  OptimizedRoute,
  Place,
  VisitorType,
} from '../types/travel';
import { getEffectiveEntryCostUsd } from '../utils/routeOptimizer';
import { fetchStreetGeometry } from '../utils/osrmRouting';

interface LiveMapProps {
  country: CountryData | null;
  mode: 'country' | 'city';
  mapStage?: 'country-label' | 'states-labels' | 'state-places' | 'city-places';
  stateMarkers?: { stateName: string; lat: number; lng: number }[];
  onSelectStateMarker?: (stateName: string) => void;
  cities: CityData[];
  selectedCityIds: string[];
  activeCity: CityData | null;
  places: Place[];
  visitorType: VisitorType;
  selectedHotel: Hotel | null;
  route: OptimizedRoute;
  showRouteLines: boolean;
  highlightedPlaceId: string | null;
  focusOnSelection?: boolean;
  liveLocation?: { lat: number; lng: number; label?: string } | null;
  onLocateMe?: () => void;
  onSelectCityMarker: (cityId: string) => void;
  onSelectPlaceMarker: (placeId: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const TILE_URLS: Record<MapLayerType, { url: string; attribution: string }> = {
  standard: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
  transit: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
};

export function LiveMap({
  country,
  mode,
  mapStage = 'country-label',
  stateMarkers = [],
  onSelectStateMarker,
  cities,
  selectedCityIds,
  activeCity,
  places,
  visitorType,
  selectedHotel,
  route,
  showRouteLines,
  highlightedPlaceId,
  focusOnSelection = false,
  liveLocation = null,
  onLocateMe,
  onSelectCityMarker,
  onSelectPlaceMarker,
}: LiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const labelsLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  const [layerType, setLayerType] = useState<MapLayerType>('standard');
  const [localTime, setLocalTime] = useState<string>('');
  const [liveTempC, setLiveTempC] = useState<number | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [20, 10],
      zoom: 2,
      zoomControl: false,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tile = L.tileLayer(TILE_URLS.standard.url, {
      attribution: TILE_URLS.standard.attribution,
      maxNativeZoom: 17,
      maxZoom: 17,
    }).addTo(map);
    map.setMaxZoom(17);

    mapRef.current = map;
    tileLayerRef.current = tile;
    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }
    if (labelsLayerRef.current) {
      labelsLayerRef.current.remove();
      labelsLayerRef.current = null;
    }
    const layerMaxZoom = layerType === 'satellite' ? 18 : 17;
    map.setMaxZoom(layerMaxZoom);
    tileLayerRef.current = L.tileLayer(TILE_URLS[layerType].url, {
      attribution: TILE_URLS[layerType].attribution,
      maxNativeZoom: layerMaxZoom,
      maxZoom: layerMaxZoom,
    }).addTo(map);
    if (layerType === 'satellite') {
      labelsLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Labels &copy; Esri',
          maxNativeZoom: 17,
          maxZoom: 18,
          pane: 'overlayPane',
        }
      ).addTo(map);
    }
  }, [layerType]);

  const liveLat = liveLocation?.lat;
  const liveLng = liveLocation?.lng;

  // Fly to country bounds in country/cities mode, or active city's places bounds in city mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !country) return;

    if (mode === 'city' && activeCity && places.length > 0) {
      const bounds = L.latLngBounds(places.map((p) => [p.lat, p.lng] as [number, number]));
      if (selectedHotel) {
        bounds.extend([selectedHotel.lat, selectedHotel.lng]);
      }
      if (
        liveLat !== undefined &&
        liveLng !== undefined &&
        Math.abs(liveLat - activeCity.lat) < 1.5 &&
        Math.abs(liveLng - activeCity.lng) < 1.5
      ) {
        bounds.extend([liveLat, liveLng]);
      }
      map.flyToBounds(bounds, { padding: [55, 55], duration: 0.9, maxZoom: 14 });
    } else if (mode === 'country' && (focusOnSelection || selectedCityIds.length > 0) && cities.length > 0) {
      const targetCities =
        selectedCityIds.length > 0
          ? cities.filter((c) => selectedCityIds.includes(c.id))
          : cities;
      const pts = (targetCities.length > 0 ? targetCities : cities).map(
        (c) => [c.lat, c.lng] as [number, number]
      );
      if (pts.length === 1) {
        map.flyTo(pts[0], 9, { duration: 0.85 });
      } else if (pts.length > 1) {
        map.flyToBounds(L.latLngBounds(pts), { padding: [65, 65], duration: 0.9, maxZoom: 9 });
      }
    } else {
      map.flyToBounds(country.bounds, { padding: [45, 45], duration: 1.0 });
    }
  }, [country, mode, activeCity, places, selectedHotel, cities, selectedCityIds, focusOnSelection, liveLat, liveLng]);

  // Fly to a specific place when clicked/highlighted in PlacesList
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== 'city' || !highlightedPlaceId) return;
    const target = places.find((p) => p.id === highlightedPlaceId);
    if (target) {
      map.flyTo([target.lat, target.lng], 15, { duration: 0.65 });
    }
  }, [highlightedPlaceId, mode, places]);

  useEffect(() => {
    if (!country) {
      return;
    }
    const updateClock = () => {
      try {
        const formatted = new Intl.DateTimeFormat('en-US', {
          timeZone: country.timezone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date());
        setLocalTime(formatted);
      } catch {
        setLocalTime('Live');
      }
    };
    updateClock();
    const timer = setInterval(updateClock, 30000);
    return () => clearInterval(timer);
  }, [country]);

  // Real-time weather from Open-Meteo (free, keyless)
  useEffect(() => {
    const lat = mode === 'city' && activeCity ? activeCity.lat : country?.center[0];
    const lng = mode === 'city' && activeCity ? activeCity.lng : country?.center[1];
    if (lat === undefined || lng === undefined) return;
    let active = true;
    void fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const temp = data?.current_weather?.temperature;
        if (active && typeof temp === 'number') {
          setLiveTempC(Math.round(temp));
        }
      })
      .catch(() => {
        if (active) setLiveTempC(null);
      });
    return () => {
      active = false;
    };
  }, [country, mode, activeCity]);

  // Render markers: either Top 10 Cities OR Active City's Places + Hotel + Meal Stops
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (liveLocation) {
      const gpsIcon = L.divIcon({
        className: 'custom-live-location-pin',
        html: `<div style="position:relative;display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
          <span style="padding:2px 7px;border-radius:999px;background:#1d4ed8;color:#ffffff;font-size:10px;font-weight:700;white-space:nowrap;border:1.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);margin-bottom:3px;">You</span>
          <div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
            <span style="position:absolute;inset:-6px;border-radius:999px;background:rgba(37,99,235,0.24);border:1.5px solid rgba(37,99,235,0.5);"></span>
            <span style="width:14px;height:14px;border-radius:50%;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.4);"></span>
          </div>
        </div>`,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });
      L.marker([liveLocation.lat, liveLocation.lng], { icon: gpsIcon, zIndexOffset: 900 })
        .bindPopup(
          `<strong>Your Live Location</strong><br/>${escapeHtml(liveLocation.label || 'Current GPS Position')}`
        )
        .addTo(group);
    }

    if (mode === 'country') {
      if (mapStage === 'country-label' && country) {
        const icon = L.divIcon({
          className: 'custom-country-pin',
          html: `<div style="
            padding:7px 14px;
            border-radius:999px;
            background:rgba(14, 165, 233, 0.94);
            color:white;
            font-weight:800;
            font-size:13px;
            letter-spacing:0.03em;
            white-space:nowrap;
            border:2.5px solid white;
            box-shadow:0 6px 20px rgba(14, 165, 233, 0.55);
          ">${country.flag} ${escapeHtml(country.name)}</div>`,
          iconSize: [140, 34],
          iconAnchor: [70, 17],
        });
        L.marker(country.center, { icon })
          .bindPopup(`<strong>${country.flag} ${escapeHtml(country.name)}</strong><br/>${escapeHtml(country.transitNote)}`)
          .addTo(group);
        return;
      }

      if (mapStage === 'states-labels' && stateMarkers.length > 0) {
        stateMarkers.forEach((st) => {
          const icon = L.divIcon({
            className: 'custom-state-pin',
            html: `<div style="
              padding:4px 9px;
              border-radius:999px;
              background:#1f2421;
              color:#ffffff;
              font-weight:700;
              font-size:11px;
              white-space:nowrap;
              border:1.5px solid #8ab4f8;
              box-shadow:0 4px 12px rgba(0,0,0,0.32);
            ">${escapeHtml(st.stateName)}</div>`,
            iconSize: [110, 24],
            iconAnchor: [55, 12],
          });
          const marker = L.marker([st.lat, st.lng], { icon });
          marker.on('click', () => onSelectStateMarker?.(st.stateName));
          marker.addTo(group);
        });
        return;
      }

      // 'state-places': show places/cities in the chosen state (or selected cities in country tour)
      const listToShow =
        focusOnSelection
          ? cities
          : cities.filter((city) => selectedCityIds.includes(city.id));
      listToShow.forEach((city, idx) => {
        const isSelected = selectedCityIds.includes(city.id);
        const icon = L.divIcon({
          className: 'custom-city-pin',
          html: `<div style="
            padding:4px 10px;
            border-radius:999px;
            background:${isSelected ? '#0f766e' : 'rgba(14, 165, 233, 0.9)'};
            color:white;
            font-weight:700;
            font-size:11px;
            white-space:nowrap;
            border:2px solid white;
            box-shadow:0 4px 12px rgba(0,0,0,0.3);
          ">${escapeHtml(city.name)}</div>`,
          iconSize: [110, 26],
          iconAnchor: [55, 13],
        });

        const marker = L.marker([city.lat, city.lng], { icon });
        marker.bindPopup(
          `<div style="font-family:Plus Jakarta Sans,sans-serif;min-width:170px">
            <strong>#${idx + 1} ${escapeHtml(city.name)}</strong><br/>
            <span style="color:#64748b;font-size:12px">${escapeHtml(city.tagline)}</span>
          </div>`
        );
        marker.on('click', () => onSelectCityMarker(city.id));
        marker.addTo(group);
      });
      return;
    }

    // City Mode: Places + Selected Hotel + Meal Stops
    const routePlaceOrder = new Map(
      route.stops
        .filter((s) => s.kind === 'place')
        .map((s, i) => [s.id, i + 1])
    );

    const visiblePlaces = showRouteLines
      ? places.filter((p) => routePlaceOrder.has(p.id))
      : places;

    visiblePlaces.forEach((place, idx) => {
      const displayNumber =
        showRouteLines && routePlaceOrder.has(place.id)
          ? routePlaceOrder.get(place.id)!
          : idx + 1;
      const isHighlighted = highlightedPlaceId === place.id;
      const icon = L.divIcon({
        className: 'custom-place-pin',
        html: `<div style="
          width:${isHighlighted ? 34 : 28}px;
          height:${isHighlighted ? 34 : 28}px;
          border-radius:50%;
          background:${isHighlighted ? '#ea580c' : '#0f766e'};
          color:white;
          font-weight:700;
          font-size:12px;
          display:flex;
          align-items:center;
          justify-content:center;
          border:2.5px solid white;
          box-shadow:0 4px 10px rgba(0,0,0,0.28);
        ">${displayNumber}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      const marker = L.marker([place.lat, place.lng], { icon });
      const restPreview = place.restaurants
        .slice(0, 2)
        .map((r) => `• ${escapeHtml(r.name)} (${r.walkMinutes}m walk, ~$${r.avgMealUsd})`)
        .join('<br/>');

      const effectiveCost = getEffectiveEntryCostUsd(place, visitorType);
      marker.bindPopup(
        `<div style="font-family:Plus Jakarta Sans,sans-serif;min-width:190px">
          <strong>#${idx + 1} ${escapeHtml(place.name)}</strong><br/>
          <span style="color:#9aa0a6;font-size:12px">${escapeHtml(place.city)} · ${
            effectiveCost === 0 ? 'Free' : `$${effectiveCost}`
          }</span>
          ${
            restPreview
              ? `<div style="margin-top:6px;font-size:11px;color:#ea580c"><strong>Nearby Dining:</strong><br/>${restPreview}</div>`
              : ''
          }
          <div style="margin-top:8px">
            <button type="button" class="wayfarer-street-view-btn" style="display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:999px;background:#0284c7;color:white;font-size:11px;font-weight:700;border:none;cursor:pointer">👁️ Street View</button>
          </div>
        </div>`
      );
      marker.on('popupopen', (evt) => {
        const btn = evt.popup.getElement()?.querySelector<HTMLButtonElement>('.wayfarer-street-view-btn');
        if (btn) {
          btn.onclick = () => {
            window.dispatchEvent(
              new CustomEvent('wayfarer:street-view', {
                detail: { name: place.name, lat: place.lat, lng: place.lng },
              })
            );
          };
        }
      });
      marker.on('click', () => onSelectPlaceMarker(place.id));
      marker.addTo(group);
    });

    if (selectedHotel) {
      const hotelIcon = L.divIcon({
        className: 'custom-hotel-pin',
        html: `<div style="
          width:26px;height:26px;border-radius:8px;
          background:#4f46e5;color:white;font-size:13px;
          display:flex;align-items:center;justify-content:center;
          border:2px solid white;box-shadow:0 3px 8px rgba(0,0,0,0.28);
        ">🏨</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      L.marker([selectedHotel.lat, selectedHotel.lng], { icon: hotelIcon })
        .bindPopup(
          `<strong>${escapeHtml(selectedHotel.name)}</strong> (${selectedHotel.rating} ★)<br/>${escapeHtml(selectedHotel.area)} · $${selectedHotel.pricePerNightUsd}/night`
        )
        .addTo(group);
    }

    route.stops
      .filter((s) => s.kind === 'restaurant')
      .forEach((meal) => {
        const icon = L.divIcon({
          className: 'custom-meal-pin',
          html: `<div style="
            width:22px;height:22px;border-radius:50%;
            background:#ea580c;color:white;font-size:11px;font-weight:700;
            display:flex;align-items:center;justify-content:center;
            border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.25);
          ">🍽</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        L.marker([meal.lat, meal.lng], { icon })
          .bindPopup(`<strong>${escapeHtml(meal.name)}</strong><br/>${escapeHtml(meal.cuisine || 'Meal Stop')} (~$${meal.costUsd})`)
          .addTo(group);
      });

    route.stops
      .filter((s) => s.kind === 'origin' || s.kind === 'metro')
      .forEach((pt) => {
        const isOrigin = pt.kind === 'origin';
        const icon = L.divIcon({
          className: 'custom-hub-pin',
          html: `<div style="
            width:28px;height:28px;border-radius:9px;
            background:${isOrigin ? '#10b981' : '#0ea5e9'};color:white;font-size:14px;
            display:flex;align-items:center;justify-content:center;
            border:2.5px solid white;box-shadow:0 4px 10px rgba(0,0,0,0.35);
          ">${isOrigin ? '📍' : '🚇'}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        L.marker([pt.lat, pt.lng], { icon })
          .bindPopup(
            isOrigin
              ? `<strong>${escapeHtml(pt.name)}</strong><br/>Live Location (Picnic Start)`
              : `<strong>${escapeHtml(pt.name)}</strong><br/>Nearest Metro Station`
          )
          .addTo(group);
      });

    route.stops
      .filter((s) => s.kind === 'hub')
      .forEach((hub) => {
        const isPicnicReturn = hub.name.includes('Return Home');
        const icon = L.divIcon({
          className: 'custom-hub-pin',
          html: `<div style="
            width:28px;height:28px;border-radius:9px;
            background:#0284c7;color:white;font-size:14px;
            display:flex;align-items:center;justify-content:center;
            border:2.5px solid white;box-shadow:0 4px 10px rgba(0,0,0,0.35);
          ">${isPicnicReturn ? '🏠' : hub.hubKind === 'airport' ? '✈' : '🚉'}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        L.marker([hub.lat, hub.lng], { icon })
          .bindPopup(
            isPicnicReturn
              ? `<strong>${escapeHtml(hub.name)}</strong><br/>Same-Day Return Home`
              : `<strong>${escapeHtml(hub.name)}</strong><br/>Final Train Station / Airport Hub`
          )
          .addTo(group);
      });
  }, [
    mode,
    country,
    cities,
    selectedCityIds,
    places,
    visitorType,
    selectedHotel,
    route.stops,
    highlightedPlaceId,
    mapStage,
    stateMarkers,
    focusOnSelection,
    liveLocation,
    showRouteLines,
    onSelectCityMarker,
    onSelectStateMarker,
    onSelectPlaceMarker,
  ]);

  // Render color-coded transit polylines in Route mode (upgrading Bus/Walk to real OSRM street geometry)
  useEffect(() => {
    const group = routeLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showRouteLines || mode !== 'city' || route.stops.length < 2) return;

    let cancelled = false;

    const drawLeg = (legIndex: number, coords: [number, number][]) => {
      if (cancelled) return;
      const leg = route.legs[legIndex];
      if (!leg) return;
      const color =
        leg.mode === 'metro'
          ? '#38bdf8'
          : leg.mode === 'bus'
            ? '#81c995'
            : leg.mode === 'auto'
              ? '#f59e0b'
              : '#bdc1c6';
      const dashArray = leg.mode === 'walk' ? '6, 6' : undefined;

      if (leg.mode !== 'walk') {
        L.polyline(coords, {
          color,
          weight: 10,
          opacity: 0.22,
          interactive: false,
        }).addTo(group);
      }

      L.polyline(coords, {
        color,
        weight: 4,
        opacity: 0.95,
        dashArray,
      })
        .bindTooltip(`${escapeHtml(leg.mode.toUpperCase())}: ${escapeHtml(leg.lineName)} (${leg.durationMinutes}m · $${leg.costUsd})`)
        .addTo(group);

      const midPoint = coords[Math.floor(coords.length / 2)];
      const emoji =
        leg.mode === 'metro'
          ? '🚇'
          : leg.mode === 'bus'
            ? '🚌'
            : leg.mode === 'auto'
              ? '🛺'
              : '🚶';
      const pillIcon = L.divIcon({
        className: 'route-time-pill',
        html: `<div style="
          padding:2px 7px;
          border-radius:999px;
          background:#0f172a;
          color:${color};
          border:1.5px solid ${color};
          font-family:JetBrains Mono,monospace;
          font-size:10px;
          font-weight:700;
          white-space:nowrap;
          box-shadow:0 4px 10px rgba(0,0,0,0.45);
        ">${emoji} ${leg.durationMinutes}m</div>`,
        iconSize: [54, 20],
        iconAnchor: [27, 10],
      });
      L.marker(midPoint, { icon: pillIcon, interactive: false }).addTo(group);
    };

    (async () => {
      for (let i = 0; i < route.legs.length; i++) {
        const leg = route.legs[i];
        const from = route.stops[i];
        const to = route.stops[i + 1];
        if (!from || !to) continue;

        const streetCoords = await fetchStreetGeometry(from.lat, from.lng, to.lat, to.lng, leg.mode);
        if (cancelled) return;
        drawLeg(
          i,
          streetCoords || [
            [from.lat, from.lng],
            [to.lat, to.lng],
          ]
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [route, showRouteLines, mode]);

  return (
    <div className={`map-stage ${layerType !== 'satellite' ? 'dark-tiles' : ''}`}>
      <div className="map-hud-top">
        {country && (
          <div className="hud-pill">
            <span>{country.flag}</span>
            <span>{mode === 'city' && activeCity ? `${activeCity.name}, ${country.name}` : country.name}</span>
            {localTime && (
              <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#8ab4f8' }}>
                <Clock size={13} /> {localTime}
              </span>
            )}
            {liveTempC !== null && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#9aa0a6' }}>
                <CloudSun size={13} /> {liveTempC}°C
              </span>
            )}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {(onLocateMe || liveLocation) && (
            <button
              type="button"
              className="hud-pill"
              title="Center on my live location"
              onClick={() => {
                if (liveLocation && mapRef.current) {
                  mapRef.current.flyTo([liveLocation.lat, liveLocation.lng], 13, { duration: 0.75 });
                }
                onLocateMe?.();
              }}
              style={{
                cursor: 'pointer',
                color: '#1d4ed8',
                borderColor: 'rgba(37, 99, 235, 0.35)',
                padding: '6px 11px',
              }}
            >
              <LocateFixed size={14} />
              <span>My Location</span>
            </button>
          )}
          <div className="layer-switch" role="group" aria-label="Map layer">
            {(['standard', 'transit', 'satellite'] as const).map((layer) => (
              <button
                key={layer}
                type="button"
                className={`layer-btn ${layerType === layer ? 'active' : ''}`}
                onClick={() => setLayerType(layer)}
              >
                {layer === 'standard' ? 'Map' : layer === 'transit' ? 'Transit' : 'Satellite'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      <div className="map-legend">
        <div className="legend-item">
          <span className="legend-dot" style={{ background: '#0f766e' }} /> {mode === 'country' ? 'Selected City' : 'Place'}
        </div>
        {mode === 'city' && (
          <>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#818cf8' }} /> Hotel
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#f59e0b' }} /> Meal
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#38bdf8' }} /> Metro
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#81c995' }} /> Bus
            </div>
          </>
        )}
      </div>
    </div>
  );
}
