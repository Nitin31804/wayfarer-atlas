import type {
  CityData,
  CurrencyCode,
  Hotel,
  InterestCategory,
  OptimizedRoute,
  Place,
  Restaurant,
  RouteMode,
  RouteStop,
  TransitLeg,
  TransitType,
  TravelVibe,
  VisitorType,
} from '../types/travel';
import { CURRENCY_RATES } from '../data/countries';

export function formatCurrency(usd: number, currency: CurrencyCode, allowFree = false): string {
  if (allowFree && usd === 0) return 'Free';
  const rate = CURRENCY_RATES[currency];
  const converted = usd * rate.perUsd;
  if (converted > 0 && converted < 10) {
    return `${rate.symbol}${converted.toFixed(2)}`;
  }
  return `${rate.symbol}${Math.round(converted).toLocaleString()}`;
}

export function getEffectiveEntryCostUsd(place: Place, visitorType: VisitorType): number {
  if (visitorType === 'native' && place.nativeEntryCostUsd !== undefined) {
    return place.nativeEntryCostUsd;
  }
  return place.entryCostUsd;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function rankTopPlaces(
  places: Place[],
  interests: InterestCategory[],
  dailyBudgetUsd: number,
  visitorType: VisitorType = 'foreigner',
  vibes: TravelVibe[] = []
): Place[] {
  const scored = places.map((place) => {
    const matchCount =
      interests.length === 0
        ? 1
        : place.categories.filter((cat) => interests.includes(cat)).length;

    let vibeBoost = 0;
    if (vibes.includes('peaceful') && (place.categories.includes('nature') || place.categories.includes('hidden'))) {
      vibeBoost += 2.5;
    }
    if (vibes.includes('solo') && (place.categories.includes('hidden') || place.categories.includes('art') || place.categories.includes('nature'))) {
      vibeBoost += 2;
    }
    if (vibes.includes('photography') && (place.categories.includes('nature') || place.categories.includes('culture') || place.categories.includes('art'))) {
      vibeBoost += 1.8;
    }
    if (vibes.includes('spiritual') && (place.categories.includes('culture') || /temple|mosque|church|monastery|ghat|shrine|tomb/i.test(`${place.name} ${place.description}`))) {
      vibeBoost += 2.5;
    }

    const effectiveCost = getEffectiveEntryCostUsd(place, visitorType);
    const budgetRatio = effectiveCost / Math.max(dailyBudgetUsd, 10);
    const budgetScore = budgetRatio <= 0.35 ? 3 : budgetRatio <= 0.65 ? 1.5 : -2;

    const hasFunCategory = place.categories.some((c) =>
      c === 'adventure' || c === 'nightlife' || c === 'hidden' || c === 'food'
    );
    const funKeywordBoost = /water|theme|zoo|park|fort|lake|mall|cinema|arcade|bowling|village|market|cafe|club|beach/i.test(
      `${place.name} ${place.description}`
    )
      ? 2.5
      : 0;
    const funBoost = (hasFunCategory ? 2 : 0) + funKeywordBoost;

    const score = matchCount * 4 + vibeBoost + budgetScore + funBoost + (place.hasMetro ? 0.5 : 0);
    return { place, score, effectiveCost };
  });

  scored.sort((a, b) => b.score - a.score || a.effectiveCost - b.effectiveCost);
  return scored.slice(0, 40).map((item) => item.place);
}

export function rankCityHotels(
  hotels: Hotel[],
  dailyBudgetUsd: number,
  firstRoutePlace?: { lat: number; lng: number } | null
): Hotel[] {
  const maxHotelBudget = Math.max(25, dailyBudgetUsd * 0.55);
  return [...hotels].sort((a, b) => {
    const aFits = a.pricePerNightUsd <= maxHotelBudget ? 1 : 0;
    const bFits = b.pricePerNightUsd <= maxHotelBudget ? 1 : 0;
    if (aFits !== bFits) return bFits - aFits;

    if (firstRoutePlace) {
      const aDist = haversineKm(a.lat, a.lng, firstRoutePlace.lat, firstRoutePlace.lng);
      const bDist = haversineKm(b.lat, b.lng, firstRoutePlace.lat, firstRoutePlace.lng);
      // Combine rating (higher is better) and proximity to Stop #1 (closer is better)
      const aScore = a.rating * 2 - aDist * 0.35;
      const bScore = b.rating * 2 - bDist * 0.35;
      if (Math.abs(aScore - bScore) > 0.05) return bScore - aScore;
    }

    return b.rating - a.rating || a.pricePerNightUsd - b.pricePerNightUsd;
  });
}

const SOUTH_ASIA_CODES = new Set(['IN', 'NP', 'BD', 'LK', 'PK']);

export function isSouthAsiaCountry(countryCode?: string): boolean {
  return SOUTH_ASIA_CODES.has((countryCode || '').trim().toUpperCase());
}

function estimateLeg(
  from: RouteStop,
  to: RouteStop,
  mode: RouteMode,
  cityHasMetro: boolean,
  friendsCount = 1,
  isPicnic = false,
  countryCode?: string
): TransitLeg {
  const distanceKm = Math.max(0.2, haversineKm(from.lat, from.lng, to.lat, to.lng));
  const southAsia = isSouthAsiaCountry(countryCode);
  const autoLabel = southAsia ? 'Auto / E-Rickshaw' : 'Cab / Rideshare';
  const sharedAutoLabel = southAsia ? 'Shared Auto / E-Rickshaw' : 'Shared Cab / Rideshare';

  if (distanceKm <= 1.0) {
    const walkMins = Math.max(4, Math.round((distanceKm / 4.5) * 60));
    return {
      fromId: from.id,
      toId: to.id,
      distanceKm,
      mode: 'walk',
      lineName: 'Scenic Walk',
      durationMinutes: walkMins,
      costUsd: 0,
      perFriendCostUsd: 0,
      alternative: {
        mode: 'auto',
        lineName: southAsia ? 'E-Rickshaw / Auto' : 'Local Cab / Taxi',
        durationMinutes: Math.max(3, Math.round(walkMins * 0.4)),
        costUsd: 0.4,
      },
    };
  }

  // Live location -> Nearest Metro Station feeder leg (walk if <= 1 km, otherwise Auto / Cab)
  if (from.kind === 'origin' && to.kind === 'metro') {
    const autoMins = Math.max(8, Math.round((distanceKm / 22) * 60 + 4));
    const autoTotalUsd = Number((0.5 + distanceKm * 0.2).toFixed(2));
    const perFriend = Number((autoTotalUsd / Math.max(1, friendsCount)).toFixed(2));
    return {
      fromId: from.id,
      toId: to.id,
      distanceKm,
      mode: 'auto',
      lineName:
        friendsCount > 1
          ? `${autoLabel} to ${to.name} (split ${friendsCount} ways)`
          : `${autoLabel} to ${to.name}`,
      durationMinutes: autoMins,
      costUsd: perFriend,
      perFriendCostUsd: perFriend,
    };
  }

  // Short-to-medium hop (1.0 - 3.5 km) in 1-Day Picnic mode: Auto / Cab split among friends
  // (Skip this when boarding directly at a Metro station so Metro -> First Visit Place stays Metro)
  if (isPicnic && from.kind !== 'metro' && distanceKm <= 3.5 && (mode === 'budget' || !from.hasMetro || !to.hasMetro)) {
    const autoMins = Math.max(6, Math.round((distanceKm / 20) * 60 + 3));
    const autoTotalUsd = Number((0.45 + distanceKm * 0.18).toFixed(2));
    const perFriend = Number((autoTotalUsd / Math.max(1, friendsCount)).toFixed(2));
    return {
      fromId: from.id,
      toId: to.id,
      distanceKm,
      mode: 'auto',
      lineName:
        friendsCount > 1
          ? `${sharedAutoLabel} (split ${friendsCount} ways)`
          : autoLabel,
      durationMinutes: autoMins,
      costUsd: perFriend,
      perFriendCostUsd: perFriend,
      alternative:
        cityHasMetro && from.hasMetro && to.hasMetro
          ? {
              mode: 'metro',
              lineName: to.metroLine || `${to.city} Metro`,
              durationMinutes: Math.max(8, Math.round((distanceKm / 30) * 60 + 6)),
              costUsd: 0.45,
            }
          : undefined,
    };
  }

  const metroAvailable = cityHasMetro && from.hasMetro && to.hasMetro;

  const metroMins = Math.max(7, Math.round((distanceKm / 32) * 60 + 5));
  const metroCost = Number((0.5 + Math.min(distanceKm * 0.1, 3.8)).toFixed(2));
  const metroLine = to.metroLine || from.metroLine || `${to.city} Metro`;

  const busMins = Math.max(10, Math.round((distanceKm / 18) * 60 + 7));
  const busCost = Number((0.35 + Math.min(distanceKm * 0.06, 2.5)).toFixed(2));
  const busLine = to.busRoute || `${to.city} City Bus`;

  let chosenMode: TransitType = 'bus';
  let chosenLine = busLine;
  let chosenMins = busMins;
  let chosenCost = busCost;
  let alt: TransitLeg['alternative'] | undefined;

  if (metroAvailable) {
    if (mode === 'budget') {
      chosenMode = 'bus';
      chosenLine = busLine;
      chosenMins = busMins;
      chosenCost = busCost;
      alt = {
        mode: 'metro',
        lineName: metroLine,
        durationMinutes: metroMins,
        costUsd: metroCost,
      };
    } else {
      chosenMode = 'metro';
      chosenLine = metroLine;
      chosenMins = metroMins;
      chosenCost = metroCost;
      alt = {
        mode: 'bus',
        lineName: busLine,
        durationMinutes: busMins,
        costUsd: busCost,
      };
    }
  }

  return {
    fromId: from.id,
    toId: to.id,
    distanceKm,
    mode: chosenMode,
    lineName: chosenLine,
    durationMinutes: chosenMins,
    costUsd: chosenCost,
    perFriendCostUsd: chosenCost,
    alternative: alt,
  };
}

function legWeight(leg: TransitLeg, mode: RouteMode): number {
  if (mode === 'time') return leg.durationMinutes;
  if (mode === 'budget') return leg.costUsd * 25 + leg.distanceKm * 0.5;
  return leg.durationMinutes + leg.costUsd * 6;
}

export function buildCityRoute(
  city: CityData,
  selectedPlaces: Place[],
  addedRestaurants: Record<string, Restaurant[]>,
  mode: RouteMode,
  manualOrderIds?: string[],
  visitorType: VisitorType = 'foreigner',
  friendsCount = 1,
  isPicnic = false,
  countryCode?: string
): OptimizedRoute {
  if (selectedPlaces.length === 0) {
    return {
      stops: [],
      legs: [],
      totalTransitMinutes: 0,
      totalTransitCostUsd: 0,
      totalEntryAndMealCostUsd: 0,
      totalDistanceKm: 0,
    };
  }

  const placeStops: RouteStop[] = selectedPlaces.map((p) => ({
    id: p.id,
    kind: 'place',
    name: p.name,
    city: p.city,
    lat: p.lat,
    lng: p.lng,
    costUsd: getEffectiveEntryCostUsd(p, visitorType),
    durationMinutes: Math.round(p.visitHours * 60),
    hasMetro: p.hasMetro,
    metroLine: p.metroLine,
    busRoute: p.busRoute,
  }));

  const picnicOriginStop: RouteStop | null =
    isPicnic && city.picnicStart
      ? {
          id: `origin-${city.id}`,
          kind: 'origin',
          name: city.picnicStart.originName || 'Your Live Location',
          city: city.name,
          lat: city.picnicStart.originLat,
          lng: city.picnicStart.originLng,
          costUsd: 0,
          durationMinutes: 0,
          hasMetro: false,
        }
      : null;

  const picnicMetroStop: RouteStop | null =
    isPicnic && city.picnicStart?.nearestMetro
      ? {
          id: `metro-${city.id}`,
          kind: 'metro',
          name: city.picnicStart.nearestMetro.name,
          city: city.name,
          lat: city.picnicStart.nearestMetro.lat,
          lng: city.picnicStart.nearestMetro.lng,
          costUsd: 0,
          durationMinutes: 0,
          hasMetro: true,
          metroLine: city.picnicStart.nearestMetro.line || 'Metro Line',
        }
      : null;

  const hubStop: RouteStop = isPicnic
    ? {
        id: `hub-${city.id}`,
        kind: 'hub',
        name: city.picnicStart
          ? `🏠 Return Home to ${city.picnicStart.originName} (Same Day)`
          : `🏠 Return Home (${city.name} Same-Day Picnic)`,
        city: city.name,
        lat: city.picnicStart ? city.picnicStart.originLat : city.lat,
        lng: city.picnicStart ? city.picnicStart.originLng : city.lng,
        costUsd: 0,
        durationMinutes: 0,
        hasMetro: city.hasMetro,
        metroLine: city.hasMetro ? 'Return Metro / Local Rail' : undefined,
        busRoute: isSouthAsiaCountry(countryCode) ? 'Return Express Bus / Auto' : 'Return Express Bus / Cab',
        hubKind: 'train',
      }
    : {
        id: `hub-${city.id}`,
        kind: 'hub',
        name: city.departureHub.name,
        city: city.name,
        lat: city.departureHub.lat,
        lng: city.departureHub.lng,
        costUsd: 0,
        durationMinutes: 0,
        hasMetro: city.hasMetro && Boolean(city.departureHub.metroLine),
        metroLine: city.departureHub.metroLine,
        busRoute: city.departureHub.busRoute,
        hubKind: city.departureHub.kind,
      };

  const startAnchor = picnicMetroStop || picnicOriginStop;

  let orderedPlaces: RouteStop[];

  if (manualOrderIds && manualOrderIds.length > 0) {
    const byId = new Map(placeStops.map((s) => [s.id, s]));
    orderedPlaces = manualOrderIds
      .map((id) => byId.get(id))
      .filter((s): s is RouteStop => Boolean(s));
    for (const s of placeStops) {
      if (!orderedPlaces.some((o) => o.id === s.id)) {
        orderedPlaces.push(s);
      }
    }
  } else {
    // Multi-start Nearest Neighbor + 2-Opt optimization ending near the city's Train Station / Airport (or Return Home in Picnic)

    const pathWeight = (seq: RouteStop[]) => {
      let total = 0;
      if (startAnchor && seq.length > 0) {
        total += legWeight(estimateLeg(startAnchor, seq[0], mode, city.hasMetro, friendsCount, isPicnic, countryCode), mode) * 1.4;
      }
      for (let i = 0; i < seq.length - 1; i++) {
        total += legWeight(estimateLeg(seq[i], seq[i + 1], mode, city.hasMetro, friendsCount, isPicnic, countryCode), mode);
      }
      // Weight the final leg from the last place to the Train Station / Airport
      if (seq.length > 0) {
        total += legWeight(estimateLeg(seq[seq.length - 1], hubStop, mode, city.hasMetro, friendsCount, isPicnic, countryCode), mode) * 1.4;
      }
      return total;
    };

    let bestPath: RouteStop[] = [...placeStops];
    let bestPathWeight = Infinity;

    for (let startIdx = 0; startIdx < placeStops.length; startIdx++) {
      const remaining = [...placeStops];
      const candidate: RouteStop[] = [remaining.splice(startIdx, 1)[0]];

      while (remaining.length > 0) {
        const current = candidate[candidate.length - 1];
        let nextIdx = 0;
        let nextBest = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const w = legWeight(estimateLeg(current, remaining[i], mode, city.hasMetro, friendsCount, isPicnic, countryCode), mode);
          if (w < nextBest) {
            nextBest = w;
            nextIdx = i;
          }
        }
        candidate.push(remaining.splice(nextIdx, 1)[0]);
      }

      // 2-opt local search (preserving last-stop proximity to Train Station / Airport)
      let improved = true;
      while (improved) {
        improved = false;
        for (let i = 0; i < candidate.length - 2; i++) {
          for (let j = i + 2; j < candidate.length; j++) {
            const nextSeq = [
              ...candidate.slice(0, i + 1),
              ...candidate.slice(i + 1, j + 1).reverse(),
              ...candidate.slice(j + 1),
            ];
            if (pathWeight(nextSeq) < pathWeight(candidate) - 0.01) {
              candidate.splice(0, candidate.length, ...nextSeq);
              improved = true;
            }
          }
        }
      }

      const w = pathWeight(candidate);
      if (w < bestPathWeight) {
        bestPathWeight = w;
        bestPath = candidate;
      }
    }

    orderedPlaces = bestPath;
  }

  const finalStops: RouteStop[] = [];
  if (picnicOriginStop) {
    finalStops.push(picnicOriginStop);
  }
  if (picnicMetroStop) {
    finalStops.push(picnicMetroStop);
  }
  for (const placeStop of orderedPlaces) {
    finalStops.push(placeStop);
    const meals = addedRestaurants[placeStop.id] || [];
    for (const meal of meals) {
      finalStops.push({
        id: `meal-${meal.id}`,
        kind: 'restaurant',
        name: meal.name,
        city: placeStop.city,
        lat: meal.lat,
        lng: meal.lng,
        costUsd: meal.avgMealUsd,
        durationMinutes: 55,
        hasMetro: placeStop.hasMetro,
        metroLine: placeStop.metroLine,
        busRoute: placeStop.busRoute,
        parentPlaceId: placeStop.id,
        cuisine: meal.cuisine,
      });
    }
  }

  // Append Return Home (picnic) or Train Station / Airport (multi-day) as the final stop
  finalStops.push(hubStop);

  const legs: TransitLeg[] = [];
  let totalTransitMinutes = 0;
  let totalTransitCostUsd = 0;
  let totalDistanceKm = 0;

  for (let i = 0; i < finalStops.length - 1; i++) {
    const leg = estimateLeg(finalStops[i], finalStops[i + 1], mode, city.hasMetro, friendsCount, isPicnic, countryCode);
    legs.push(leg);
    totalTransitMinutes += leg.durationMinutes;
    totalTransitCostUsd += leg.costUsd;
    totalDistanceKm += leg.distanceKm;
  }

  const totalEntryAndMealCostUsd = finalStops.reduce((sum, s) => sum + s.costUsd, 0);

  return {
    stops: finalStops,
    legs,
    totalTransitMinutes,
    totalTransitCostUsd: Number(totalTransitCostUsd.toFixed(2)),
    totalEntryAndMealCostUsd: Number(totalEntryAndMealCostUsd.toFixed(2)),
    totalDistanceKm: Number(totalDistanceKm.toFixed(1)),
  };
}
