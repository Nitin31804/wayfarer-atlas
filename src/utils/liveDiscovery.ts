import type { CityData, CountryData, Hotel, InterestCategory, Place, Restaurant } from '../types/travel';
import { haversineKm } from './routeOptimizer';

const enrichedCityIds = new Set<string>();

const JUNK_PLACE_RE = /\b(security|office|hospital|clinic|medical|blood\s*bank|pharmacy|dispensary|gate|entrance|exit|slide|toilet|washroom|restroom|parking|atm|bank|school|college|apartments?|residency|society|tower|sector|block)\b/i;

function mapOsmTagToCategories(tag: string): InterestCategory[] {
  if (/museum|gallery/.test(tag)) return ['art', 'culture'];
  if (/viewpoint|park|garden|nature_reserve|picnic_site/.test(tag)) return ['nature', 'adventure'];
  if (/zoo|theme_park|water_park/.test(tag)) return ['adventure', 'nightlife'];
  if (/castle|monument|ruins|fort|memorial/.test(tag)) return ['culture', 'hidden'];
  return ['nature', 'hidden'];
}

export async function discoverPicnicAroundLocation(
  originName: string,
  lat: number,
  lng: number,
  fallbackCity: CityData
): Promise<CityData> {
  try {
    const res = await fetch(
      `/api/proxy/discover-picnic?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
    );
    if (!res.ok) return fallbackCity;
    const data = await res.json();
    const osmPlaces = (data?.places || []) as { name: string; lat: number; lng: number; tag: string }[];
    const osmRestaurants = (data?.restaurants || []) as { name: string; lat: number; lng: number; cuisine: string }[];
    const nearestMetro = (data?.nearestMetro || null) as {
      name: string;
      lat: number;
      lng: number;
      line?: string;
    } | null;

    const picnicStart = {
      originName,
      originLat: lat,
      originLng: lng,
      nearestMetro,
    };

    if (osmPlaces.length < 3) {
      return {
        ...fallbackCity,
        picnicStart,
        departureHub: {
          ...fallbackCity.departureHub,
          name: `🏠 Return Home to ${originName}`,
          lat,
          lng,
        },
      };
    }

    const osmMappedPlaces: Place[] = osmPlaces
      .filter((op) => op.name && !JUNK_PLACE_RE.test(op.name))
      .slice(0, 40)
      .map((op, idx) => {
      const distFromHome = haversineKm(lat, lng, op.lat, op.lng);
      const fallback = fallbackCity.places[idx % fallbackCity.places.length];
      const nearbyRests: Restaurant[] = osmRestaurants
        .map((r, rIdx) => {
          const distM = Math.max(80, Math.round(haversineKm(op.lat, op.lng, r.lat, r.lng) * 1000));
          return {
            id: `picnic-r-${idx}-${rIdx}`,
            name: r.name,
            cuisine: r.cuisine,
            rating: Number((4.4 + ((rIdx % 5) * 0.1)).toFixed(1)),
            priceTier: (rIdx % 2 === 0 ? 1 : 2) as 1 | 2,
            avgMealUsd: rIdx % 2 === 0 ? 3 : 7,
            walkMinutes: Math.max(2, Math.round(distM / 75)),
            walkMeters: distM,
            signatureDish: 'Local Favorite',
            dietaryTags: ['Same-Day Picnic'],
            lat: r.lat,
            lng: r.lng,
            isLiveOsm: true,
          };
        })
        .sort((a, b) => a.walkMeters - b.walkMeters)
        .slice(0, 4);

      return {
        ...fallback,
        id: `picnic-osm-${idx + 1}`,
        name: op.name,
        city: `${distFromHome.toFixed(1)} km from ${originName}`,
        description: `Same-day ${op.tag.replace(/_/g, ' ')} picnic spot (${distFromHome.toFixed(1)} km from ${originName} — return same evening).`,
        categories: mapOsmTagToCategories(op.tag),
        lat: op.lat,
        lng: op.lng,
        hasMetro: Boolean(nearestMetro) || fallbackCity.hasMetro,
        metroLine: nearestMetro?.line || (fallbackCity.hasMetro ? fallback.metroLine : undefined),
        busRoute: fallbackCity.hasMetro ? fallback.busRoute : 'Local Bus / Auto / Cab',
        restaurants: nearbyRests.length > 0 ? nearbyRests : fallback.restaurants,
        isLiveOsm: true,
      };
    });

    const seenPicnicNames = new Set(osmMappedPlaces.map((p) => p.name.toLowerCase()));
    const nearbyCurated = fallbackCity.places.filter(
      (p) => !seenPicnicNames.has(p.name.toLowerCase()) && haversineKm(lat, lng, p.lat, p.lng) <= 60
    );
    const updatedPlaces: Place[] = [...osmMappedPlaces, ...nearbyCurated].slice(0, 40);

    return {
      ...fallbackCity,
      id: `picnic-${originName.toLowerCase().replace(/\s+/g, '-')}`,
      name: `Near ${originName}`,
      tagline: `Same-day picnic spots within 45 km of ${originName}`,
      lat,
      lng,
      hasMetro: Boolean(nearestMetro) || fallbackCity.hasMetro,
      picnicStart,
      places: updatedPlaces,
      departureHub: {
        name: `🏠 Return Home to ${originName} (Same Day)`,
        kind: 'train',
        lat,
        lng,
        metroLine: fallbackCity.hasMetro ? 'Return Metro / Local Rail' : undefined,
        busRoute: 'Return Express Bus / Auto',
      },
    };
  } catch {
    return fallbackCity;
  }
}

export async function discoverRealCitiesForCountry(
  countryName: string,
  fallbackCountry: CountryData
): Promise<CountryData> {
  try {
    const res = await fetch(`/api/proxy/discover-country?country=${encodeURIComponent(countryName)}`);
    if (!res.ok) return fallbackCountry;
    const data = await res.json();
    const osmCities = data?.cities as { name: string; lat: number; lng: number }[] | undefined;
    if (!osmCities || osmCities.length < 2) return fallbackCountry;

    const updatedCities: CityData[] = osmCities.slice(0, 10).map((oc, idx) => {
      const template = fallbackCountry.cities[idx % fallbackCountry.cities.length];
      return {
        ...template,
        id: `osm-${countryName.toLowerCase().replace(/\s+/g, '-')}-${idx + 1}`,
        name: oc.name,
        tagline: `Real-world OpenStreetMap destination in ${countryName}`,
        lat: oc.lat,
        lng: oc.lng,
        departureHub: {
          ...template.departureHub,
          name: `${oc.name} Central Station`,
          lat: Number((oc.lat + 0.004).toFixed(4)),
          lng: Number((oc.lng + 0.005).toFixed(4)),
        },
      };
    });

    return {
      ...fallbackCountry,
      cities: updatedCities,
    };
  } catch {
    return fallbackCountry;
  }
}

export async function enrichCityWithLiveOSM(city: CityData): Promise<CityData> {
  // Skip flagship handcrafted cities (Tokyo, Kyoto, Rome) or already enriched cities
  if (
    enrichedCityIds.has(city.id) ||
    ['jp-tokyo', 'jp-kyoto', 'it-rome'].includes(city.id)
  ) {
    return city;
  }

  try {
    const res = await fetch(
      `/api/proxy/discover-city?lat=${encodeURIComponent(city.lat)}&lng=${encodeURIComponent(city.lng)}`
    );
    if (!res.ok) return city;
    const data = await res.json();
    const osmPlaces = (data?.places || []) as { name: string; lat: number; lng: number; tag: string }[];
    const osmHotels = (data?.hotels || []) as { name: string; lat: number; lng: number; kind: string }[];
    const osmRestaurants = (data?.restaurants || []) as { name: string; lat: number; lng: number; cuisine: string }[];
    const osmHub = data?.hub as { name: string; lat: number; lng: number; kind: 'train' | 'airport' } | null;

    enrichedCityIds.add(city.id);

    const osmMappedCityPlaces: Place[] =
      osmPlaces.length >= 4
        ? osmPlaces
            .filter((op) => op.name && !JUNK_PLACE_RE.test(op.name))
            .slice(0, 35)
            .map((op, idx) => {
            const fallback = city.places[idx % city.places.length];
            const nearbyRests: Restaurant[] = osmRestaurants
              .map((r, rIdx) => {
                const distM = Math.max(80, Math.round(haversineKm(op.lat, op.lng, r.lat, r.lng) * 1000));
                return {
                  id: `${city.id}-osm-r-${idx}-${rIdx}`,
                  name: r.name,
                  cuisine: r.cuisine,
                  rating: Number((4.4 + ((rIdx % 5) * 0.1)).toFixed(1)),
                  priceTier: (rIdx % 2 === 0 ? 1 : 2) as 1 | 2,
                  avgMealUsd: rIdx % 2 === 0 ? 10 : 18,
                  walkMinutes: Math.max(2, Math.round(distM / 75)),
                  walkMeters: distM,
                  signatureDish: 'Local Specialty',
                  dietaryTags: ['OpenStreetMap Verified'],
                  lat: r.lat,
                  lng: r.lng,
                  isLiveOsm: true,
                };
              })
              .sort((a, b) => a.walkMeters - b.walkMeters)
              .slice(0, 2);

            return {
              ...fallback,
              id: `${city.id}-osm-p${idx + 1}`,
              name: op.name,
              city: city.name,
              description: `Real ${op.tag} landmark in ${city.name} (via OpenStreetMap).`,
              categories: mapOsmTagToCategories(op.tag),
              lat: op.lat,
              lng: op.lng,
              restaurants: nearbyRests.length > 0 ? nearbyRests : fallback.restaurants,
              isLiveOsm: true,
            };
          })
        : city.places;

    const seenCityPlaceNames = new Set(osmMappedCityPlaces.map((p) => p.name.toLowerCase()));
    const updatedPlaces: Place[] = [
      ...osmMappedCityPlaces,
      ...city.places.filter((p) => !seenCityPlaceNames.has(p.name.toLowerCase())),
    ].slice(0, 40);

    const updatedHotels: Hotel[] = await (async () => {
      try {
        const amadeusRes = await fetch(
          `/api/live/hotels?lat=${encodeURIComponent(city.lat)}&lng=${encodeURIComponent(city.lng)}`
        );
        if (amadeusRes.ok) {
          const amadeusData = await amadeusRes.json();
          if (amadeusData?.live && Array.isArray(amadeusData.hotels) && amadeusData.hotels.length > 0) {
            return amadeusData.hotels as Hotel[];
          }
        }
      } catch {
        // fall back to OSM/curated hotels
      }

      return osmHotels.length >= 2
        ? osmHotels.slice(0, 4).map((oh, idx) => {
            const fallback = city.hotels[idx % city.hotels.length];
            return {
              ...fallback,
              id: `${city.id}-osm-h${idx + 1}`,
              name: oh.name,
              area: `${city.name} (${oh.kind})`,
              lat: oh.lat,
              lng: oh.lng,
            };
          })
        : city.hotels;
    })();

    return {
      ...city,
      places: updatedPlaces,
      hotels: updatedHotels,
      departureHub: osmHub
        ? {
            ...city.departureHub,
            name: osmHub.name,
            kind: osmHub.kind,
            lat: osmHub.lat,
            lng: osmHub.lng,
          }
        : city.departureHub,
    };
  } catch {
    return city;
  }
}
