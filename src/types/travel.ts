export type InterestCategory =
  | 'culture'
  | 'nature'
  | 'food'
  | 'adventure'
  | 'beaches'
  | 'art'
  | 'nightlife'
  | 'hidden';

export type TravelVibe = 'peaceful' | 'solo' | 'photography' | 'spiritual';

export type BudgetTier = 1 | 2 | 3 | 4; // $ | $$ | $$$ | $$$$

export type VisitorType = 'foreigner' | 'native';

export type TripMode = 'picnic' | 'states' | 'country';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY';

export type RouteMode = 'balanced' | 'budget' | 'time';

export type TransitType = 'metro' | 'bus' | 'walk' | 'auto';

export type MapLayerType = 'standard' | 'transit' | 'satellite';

export interface Restaurant {
  id: string;
  name: string;
  cuisine: string;
  rating: number;
  priceTier: 1 | 2 | 3;
  avgMealUsd: number;
  walkMinutes: number;
  walkMeters: number;
  signatureDish: string;
  dietaryTags: string[];
  lat: number;
  lng: number;
  isLiveOsm?: boolean;
}

export interface Hotel {
  id: string;
  name: string;
  rating: number;
  pricePerNightUsd: number;
  budgetTier: BudgetTier;
  area: string;
  amenities: string[];
  lat: number;
  lng: number;
  isLiveOsm?: boolean;
}

export interface Place {
  id: string;
  name: string;
  city: string;
  description: string;
  categories: InterestCategory[];
  budgetTier: BudgetTier;
  entryCostUsd: number;
  nativeEntryCostUsd?: number;
  visitHours: number;
  lat: number;
  lng: number;
  hasMetro: boolean;
  metroLine?: string;
  busRoute: string;
  restaurants: Restaurant[];
  isLiveOsm?: boolean;
}

export interface DepartureHub {
  name: string;
  kind: 'train' | 'airport';
  lat: number;
  lng: number;
  metroLine?: string;
  busRoute: string;
}

export interface PicnicStart {
  originName: string;
  originLat: number;
  originLng: number;
  nearestMetro?: {
    name: string;
    lat: number;
    lng: number;
    line?: string;
  } | null;
}

export interface CityData {
  id: string;
  name: string;
  tagline: string;
  categories: InterestCategory[];
  lat: number;
  lng: number;
  hasMetro: boolean;
  transitSummary: string;
  departureHub: DepartureHub;
  picnicStart?: PicnicStart;
  hotels: Hotel[];
  places: Place[];
}

export interface CountryData {
  code: string;
  name: string;
  flag: string;
  localCurrency: string;
  usdToLocalRate: number;
  timezone: string;
  center: [number, number];
  bounds: [[number, number], [number, number]];
  avgWeatherC: number;
  weatherLabel: string;
  hasMetroSystem: boolean;
  hasDualPricing?: boolean;
  transitNote: string;
  cities: CityData[];
}

export interface RouteStop {
  id: string;
  kind: 'origin' | 'metro' | 'place' | 'restaurant' | 'hub';
  name: string;
  city: string;
  lat: number;
  lng: number;
  costUsd: number;
  durationMinutes: number;
  hasMetro: boolean;
  metroLine?: string;
  busRoute?: string;
  parentPlaceId?: string;
  cuisine?: string;
  hubKind?: 'train' | 'airport';
}

export interface TransitLeg {
  fromId: string;
  toId: string;
  distanceKm: number;
  mode: TransitType;
  lineName: string;
  durationMinutes: number;
  costUsd: number;
  perFriendCostUsd?: number;
  alternative?: {
    mode: TransitType;
    lineName: string;
    durationMinutes: number;
    costUsd: number;
  };
}

export interface OptimizedRoute {
  stops: RouteStop[];
  legs: TransitLeg[];
  totalTransitMinutes: number;
  totalTransitCostUsd: number;
  totalEntryAndMealCostUsd: number;
  totalDistanceKm: number;
}

export interface CityRouteBundle {
  city: CityData;
  route: OptimizedRoute;
}

export interface UserProfile {
  id: string;
  name: string;
  gmail: string;
  nativeCountry: string;
  createdAt: string;
}
