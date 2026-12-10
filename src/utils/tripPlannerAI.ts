import { CURATED_COUNTRIES, CURRENCY_RATES, generateDynamicCountry } from '../data/countries';
import { discoverRealCitiesForCountry, enrichCityWithLiveOSM } from './liveDiscovery';
import type {
  CityData,
  CountryData,
  CurrencyCode,
  Hotel,
  InterestCategory,
  Restaurant,
  RouteMode,
  VisitorType,
} from '../types/travel';
import { buildCityRoute, formatCurrency, rankCityHotels, rankTopPlaces } from './routeOptimizer';

export interface GeneratedTripPlan {
  country: CountryData;
  currency: CurrencyCode;
  totalBudget: number;
  days: number;
  interests: InterestCategory[];
  selectedCities: CityData[];
  includedPlaceIds: string[];
  hotelsByCity: Record<string, Hotel>;
  addedRestaurants: Record<string, Restaurant[]>;
  routeMode: RouteMode;
  visitorType: VisitorType;
  summaryLines: string[];
  totalEstimatedCostUsd: number;
}

export interface AIChatResult {
  kind: 'plan' | 'qa';
  answerText: string;
  plan?: GeneratedTripPlan;
}

const CITY_TO_COUNTRY: Record<string, string> = {
  rome: 'Italy',
  florence: 'Italy',
  venice: 'Italy',
  milan: 'Italy',
  naples: 'Italy',
  paris: 'France',
  lyon: 'France',
  nice: 'France',
  strasbourg: 'France',
  tokyo: 'Japan',
  kyoto: 'Japan',
  osaka: 'Japan',
  fukuoka: 'Japan',
  sapporo: 'Japan',
  bangkok: 'Thailand',
  phuket: 'Thailand',
  'chiang mai': 'Thailand',
  london: 'United Kingdom',
  edinburgh: 'United Kingdom',
  'new york': 'United States',
  'los angeles': 'United States',
  'san francisco': 'United States',
  barcelona: 'Spain',
  madrid: 'Spain',
  seville: 'Spain',
  amsterdam: 'Netherlands',
  berlin: 'Germany',
  munich: 'Germany',
  prague: 'Czechia',
  vienna: 'Austria',
  zurich: 'Switzerland',
  bali: 'Indonesia',
  dubai: 'United Arab Emirates',
  singapore: 'Singapore',
  seoul: 'South Korea',
  busan: 'South Korea',
  sydney: 'Australia',
  melbourne: 'Australia',
  delhi: 'India',
  'new delhi': 'India',
  jaipur: 'India',
  mumbai: 'India',
  goa: 'India',
  agra: 'India',
  bengaluru: 'India',
};

function detectTravelQuestion(prompt: string): string | null {
  const lower = prompt.toLowerCase();
  const isPackingOrWeather =
    /\b(pack|packing|wear|clothes|weather|climate|rain|temperature|best time|when to visit|visa|plug|adapter|tipping|safe|safety)\b/.test(
      lower
    );
  const isExplicitPlanRequest = /\b(plan|itinerary|route|tour|schedule|\d+\s*-?\s*day|\d+\s*-?\s*week)\b/.test(lower);

  if (isPackingOrWeather && !isExplicitPlanRequest) {
    const matchedCity = Object.keys(CITY_TO_COUNTRY).find((c) => lower.includes(c));
    const matchedCountry = CURATED_COUNTRIES.find((c) => lower.includes(c.name.toLowerCase()))?.name;
    const place = matchedCity
      ? `${matchedCity.replace(/\b\w/g, (m) => m.toUpperCase())} (${CITY_TO_COUNTRY[matchedCity]})`
      : matchedCountry || 'your destination';

    if (lower.includes('pack') || lower.includes('wear') || lower.includes('clothes')) {
      const isWinter = /\b(december|january|february|winter|cold)\b/.test(lower);
      return isWinter
        ? `Packing tips for ${place} in winter: bring a warm waterproof coat, thermal/knit layers, comfortable waterproof walking shoes for cobblestones, a compact umbrella, scarf/gloves, and a universal power adapter.`
        : `Packing tips for ${place}: pack breathable layers, comfortable walking shoes, a light rain jacket, sunscreen/sunglasses, a daypack for sightseeing, and a universal power adapter.`;
    }
    return `Travel tip for ${place}: Spring (April–May) and Autumn (September–October) generally offer mild weather and lighter crowds. Check local transit passes, carry a reusable water bottle, and book major attractions 1–2 weeks ahead.`;
  }

  const hasTravelKeyword =
    /\b(trip|travel|plan|itinerary|tour|visit|explore|holiday|vacation|budget|hotel|stay|food|beach|culture|day|days|week)\b/.test(
      lower
    ) ||
    Boolean(Object.keys(CITY_TO_COUNTRY).find((c) => lower.includes(c))) ||
    Boolean(CURATED_COUNTRIES.find((c) => lower.includes(c.name.toLowerCase())));

  if (!hasTravelKeyword) {
    return `I'm a travel route planner! Try asking for a destination, duration, or travel tip—for example: "5-day Italy food & art tour for €1500" or "What should I pack for Rome in December?"`;
  }

  return null;
}

const KEYWORD_INTERESTS: { words: string[]; cat: InterestCategory }[] = [
  { words: ['food', 'eat', 'ramen', 'pizza', 'street food', 'market', 'cuisine', 'culinary'], cat: 'food' },
  { words: ['culture', 'temple', 'shrine', 'history', 'historic', 'palace', 'heritage', 'ancient'], cat: 'culture' },
  { words: ['nature', 'park', 'mountain', 'scenic', 'lake', 'forest', 'garden'], cat: 'nature' },
  { words: ['beach', 'coast', 'island', 'sea', 'ocean', 'surf'], cat: 'beaches' },
  { words: ['art', 'museum', 'gallery', 'design', 'architecture'], cat: 'art' },
  { words: ['trek', 'hike', 'adventure', 'climb', 'rafting', 'trail'], cat: 'adventure' },
  { words: ['night', 'nightlife', 'bar', 'neon', 'evening', 'party'], cat: 'nightlife' },
  { words: ['hidden', 'quiet', 'local', 'secret', 'offbeat'], cat: 'hidden' },
];

export async function generateFullTripFromPrompt(
  prompt: string,
  fallbackCountry: CountryData | null,
  fallbackCurrency: CurrencyCode,
  fallbackBudget: number,
  fallbackDays: number,
  fallbackVisitorType: VisitorType = 'foreigner'
): Promise<AIChatResult> {
  const lower = prompt.toLowerCase();

  const qaReply = detectTravelQuestion(prompt);
  if (qaReply) {
    return { kind: 'qa', answerText: qaReply };
  }

  // Optional local Ollama LLM intent extraction
  let llmIntent: {
    country?: string;
    days?: number;
    budget?: number;
    currency?: CurrencyCode;
    interests?: InterestCategory[];
    routeMode?: RouteMode;
    visitorType?: VisitorType;
  } | null = null;
  try {
    const aiRes = await fetch('/api/ai/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    if (aiRes.ok) {
      const aiData = await aiRes.json();
      if (aiData?.llm && aiData?.intent) {
        llmIntent = aiData.intent;
      }
    }
  } catch {
    // fallback to fast deterministic parser
  }

  // 1. Detect country from LLM, curated list, city-to-country map, or Nominatim
  const targetCountryText = llmIntent?.country || prompt;
  let country: CountryData | null =
    CURATED_COUNTRIES.find((c) => targetCountryText.toLowerCase().includes(c.name.toLowerCase())) || null;

  if (!country) {
    const cityKey = Object.keys(CITY_TO_COUNTRY).find((c) => lower.includes(c));
    if (cityKey) {
      const mappedCountry = CITY_TO_COUNTRY[cityKey];
      country = CURATED_COUNTRIES.find((c) => c.name.toLowerCase() === mappedCountry.toLowerCase()) || null;
    }
  }

  if (!country) {
    // Check if user named a country like "plan a trip to Spain" or "explore Brazil"
    const countryMatch = prompt.match(
      /(?:to|in|for|visit|explore)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/
    );
    const candidateName = countryMatch?.[1]?.trim();
    if (
      candidateName &&
      !['Budget', 'Food', 'Culture', 'Nature', 'Beach', 'Route', 'Trip', 'Days'].includes(candidateName)
    ) {
      try {
        const res = await fetch(
          `/api/proxy/geocode?country=${encodeURIComponent(candidateName)}`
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
          const displayName = item.display_name.split(',')[0].trim();
          const base = generateDynamicCountry(displayName, [lat, lng], bounds);
          country = await discoverRealCitiesForCountry(displayName, base);
        }
      } catch {
        // fallback to active country
      }
    }
  }

  if (!country) {
    country = fallbackCountry || CURATED_COUNTRIES[0];
  }

  // 2. Detect days (including hours / same-day / tomorrow / picnic intents)
  let days = llmIntent?.days || fallbackDays;
  const daysMatch = lower.match(/(\d+)\s*(?:-|\s)?(?:day|days)/);
  const weekMatch = lower.match(/(\d+)\s*(?:-|\s)?(?:week|weeks)/);
  const hoursMatch = lower.match(/(\d+)\s*(?:-|\s)?(?:hr|hrs|hour|hours)/);
  if (daysMatch) {
    days = Math.max(1, Math.min(30, parseInt(daysMatch[1], 10)));
  } else if (weekMatch) {
    days = Math.max(1, Math.min(30, parseInt(weekMatch[1], 10) * 7));
  } else if (hoursMatch || /\b(today|tomorrow|picnic|half day|same day|local)\b/.test(lower)) {
    days = 1;
  }

  // 3. Detect currency & budget
  let currency: CurrencyCode = fallbackCurrency;
  if (lower.includes('€') || lower.includes('eur')) currency = 'EUR';
  else if (lower.includes('£') || lower.includes('gbp')) currency = 'GBP';
  else if (lower.includes('₹') || lower.includes('inr') || lower.includes('rs')) currency = 'INR';
  else if (lower.includes('¥') || lower.includes('jpy')) currency = 'JPY';
  else if (lower.includes('$') || lower.includes('usd')) currency = 'USD';

  let totalBudget = fallbackBudget;
  const numMatch = prompt.replace(/,/g, '').match(/[$€£₹¥]?\s*(\d{3,6})/);
  if (numMatch) {
    totalBudget = Math.max(150, parseInt(numMatch[1], 10));
  } else if (lower.includes('luxury') || lower.includes('comfort')) {
    totalBudget = Math.round(3200 * CURRENCY_RATES[currency].perUsd);
  } else if (lower.includes('cheap') || lower.includes('backpack') || lower.includes('low budget')) {
    totalBudget = Math.round(550 * CURRENCY_RATES[currency].perUsd);
  }

  // 4. Detect exploration interests
  const detectedInterests: InterestCategory[] = [];
  for (const kw of KEYWORD_INTERESTS) {
    if (kw.words.some((w) => lower.includes(w)) && !detectedInterests.includes(kw.cat)) {
      detectedInterests.push(kw.cat);
    }
  }
  const interests: InterestCategory[] =
    detectedInterests.length > 0 ? detectedInterests : ['culture', 'food', 'nature'];

  // 5. Choose route mode & visitor type
  const visitorType: VisitorType =
    llmIntent?.visitorType ||
    (lower.includes('native') ||
    lower.includes('citizen') ||
    lower.includes('indian') ||
    lower.includes('resident')
      ? 'native'
      : lower.includes('foreigner') || lower.includes('international')
        ? 'foreigner'
        : fallbackVisitorType);

  const dailyBudgetUsd = totalBudget / CURRENCY_RATES[currency].perUsd / Math.max(days, 1);
  const routeMode: RouteMode =
    llmIntent?.routeMode ||
    (lower.includes('cheap') || lower.includes('least budget') || dailyBudgetUsd < 70
      ? 'budget'
      : lower.includes('fast') || lower.includes('shortest')
        ? 'time'
        : 'balanced');

  // 6. Pick 1 city for 1-day/hour trips, or 2–3 best cities for multi-day trips
  const cityCount = days === 1 ? 1 : days >= 6 ? 3 : 2;
  const rankedCities = [...country.cities].sort((a, b) => {
    const aMentioned = lower.includes(a.name.toLowerCase()) ? 10 : 0;
    const bMentioned = lower.includes(b.name.toLowerCase()) ? 10 : 0;
    if (aMentioned !== bMentioned) return bMentioned - aMentioned;
    const aScore = a.categories.filter((c) => interests.includes(c)).length;
    const bScore = b.categories.filter((c) => interests.includes(c)).length;
    return bScore - aScore;
  });
  const selectedCitiesRaw = rankedCities.slice(0, cityCount);
  const selectedCities = await Promise.all(selectedCitiesRaw.map((c) => enrichCityWithLiveOSM(c)));

  // 7. Pick best-rated hotel per city within budget + places + 1 signature meal stop per city + build 2-opt route
  const hotelsByCity: Record<string, Hotel> = {};
  const addedRestaurants: Record<string, Restaurant[]> = {};
  const includedPlaceIds: string[] = [];
  const summaryLines: string[] = [];
  let totalEstimatedCostUsd = 0;

  selectedCities.forEach((city, idx) => {
    const placeLimit = days === 1 ? Math.min(5, Math.max(3, hoursMatch ? parseInt(hoursMatch[1], 10) : 4)) : 10;
    const top10 = rankTopPlaces(city.places, interests, dailyBudgetUsd, visitorType).slice(0, placeLimit);
    for (const p of top10) {
      if (!includedPlaceIds.includes(p.id)) includedPlaceIds.push(p.id);
    }
    const mealPlace = top10[Math.min(2, top10.length - 1)] || top10[0];
    if (mealPlace && mealPlace.restaurants[0]) {
      addedRestaurants[mealPlace.id] = [mealPlace.restaurants[0]];
    }

    const route = buildCityRoute(
      city,
      top10,
      addedRestaurants,
      routeMode,
      undefined,
      visitorType,
      1,
      days === 1,
      country.code
    );
    const firstStop = route.stops.find((s) => s.kind === 'place') || null;
    const hotelCapUsd = Math.max(18, dailyBudgetUsd * 0.55);
    const rankedHotels = rankCityHotels(city.hotels, dailyBudgetUsd, firstStop);
    const bestHotel =
      rankedHotels.find((h) => h.pricePerNightUsd <= hotelCapUsd) ||
      [...rankedHotels].sort((a, b) => a.pricePerNightUsd - b.pricePerNightUsd)[0];

    if (bestHotel && days > 1) {
      hotelsByCity[city.id] = bestHotel;
      const nights = Math.max(1, Math.round(days / selectedCities.length));
      totalEstimatedCostUsd += bestHotel.pricePerNightUsd * nights;
    }

    totalEstimatedCostUsd += route.totalTransitCostUsd + route.totalEntryAndMealCostUsd;

    const transitHours = Math.floor(route.totalTransitMinutes / 60);
    const transitMins = route.totalTransitMinutes % 60;
    const transitStr = transitHours > 0 ? `${transitHours}h ${transitMins}m` : `${transitMins}m`;
    const stayPrice = formatCurrency(bestHotel?.pricePerNightUsd || 60, currency, false);
    const farePrice = formatCurrency(route.totalTransitCostUsd, currency, false);

    summaryLines.push(
      days === 1
        ? `${city.name} Day Plan: ${top10.length}-stop ${routeMode} route (${route.totalDistanceKm} km, ${transitStr} transit, ${farePrice} fare) + meal at ${mealPlace?.restaurants[0]?.name || 'local cafe'}.`
        : `Stop ${idx + 1} — ${city.name}: Stay at ${bestHotel?.name || 'Central Hotel'} (${bestHotel?.rating || 4.7}★, ${stayPrice}/nt). ${top10.length}-place ${routeMode} loop (${route.totalDistanceKm} km, ${transitStr} transit, ${farePrice} fare) + meal at ${mealPlace?.restaurants[0]?.name || 'local spot'}.`
    );
  });

  const plan: GeneratedTripPlan = {
    country,
    currency,
    totalBudget,
    days,
    interests,
    selectedCities,
    includedPlaceIds,
    hotelsByCity,
    addedRestaurants,
    routeMode,
    visitorType,
    summaryLines,
    totalEstimatedCostUsd: Math.round(totalEstimatedCostUsd),
  };

  const sym = CURRENCY_RATES[currency].symbol;
  return {
    kind: 'plan',
    answerText: `I prepared your ${days}-day ${country.flag} ${country.name} itinerary (${sym}${totalBudget.toLocaleString()} ${currency} budget) and updated the live map!`,
    plan,
  };
}
