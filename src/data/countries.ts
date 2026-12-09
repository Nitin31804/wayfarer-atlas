import type { CityData, CountryData, DepartureHub, Hotel, InterestCategory, Place, TravelVibe } from '../types/travel';

export const CURRENCY_RATES: Record<string, { symbol: string; perUsd: number }> = {
  USD: { symbol: '$', perUsd: 1 },
  EUR: { symbol: '€', perUsd: 0.92 },
  GBP: { symbol: '£', perUsd: 0.79 },
  INR: { symbol: '₹', perUsd: 84.5 },
  JPY: { symbol: '¥', perUsd: 153 },
};

export const INTEREST_OPTIONS: { id: InterestCategory; label: string; emoji: string }[] = [
  { id: 'culture', label: 'Culture & History', emoji: '🏛️' },
  { id: 'nature', label: 'Nature & Scenic', emoji: '🌿' },
  { id: 'food', label: 'Food & Markets', emoji: '🍜' },
  { id: 'adventure', label: 'Adventure & Trek', emoji: '🥾' },
  { id: 'beaches', label: 'Beaches & Coast', emoji: '🏖️' },
  { id: 'art', label: 'Art & Museums', emoji: '🎨' },
  { id: 'nightlife', label: 'City & Nightlife', emoji: '🌃' },
  { id: 'hidden', label: 'Hidden Gems', emoji: '💎' },
];

export const TRAVEL_VIBES: { id: TravelVibe; label: string; emoji: string }[] = [
  { id: 'peaceful', label: 'Peaceful & Quiet', emoji: '🧘' },
  { id: 'solo', label: 'Solo / Introvert', emoji: '🎧' },
  { id: 'photography', label: 'Scenic & Photo', emoji: '📸' },
  { id: 'spiritual', label: 'Spiritual & Heritage', emoji: '🛕' },
];

interface CitySeed {
  id: string;
  name: string;
  tagline: string;
  categories: InterestCategory[];
  lat: number;
  lng: number;
  hasMetro: boolean;
  transitSummary: string;
  departureHub: DepartureHub;
  spots: {
    name: string;
    desc: string;
    cats: InterestCategory[];
    cost: number;
    nativeCost?: number;
    hours: number;
    dLat: number;
    dLng: number;
    metroLine?: string;
    busRoute: string;
    restName: string;
    cuisine: string;
    dish: string;
    mealUsd: number;
  }[];
  hotels: {
    name: string;
    rating: number;
    priceUsd: number;
    tier: 1 | 2 | 3 | 4;
    area: string;
    amenities: string[];
    dLat: number;
    dLng: number;
  }[];
}

function makeCity(seed: CitySeed): CityData {
  const places: Place[] = seed.spots.map((s, idx) => {
    const pLat = Number((seed.lat + s.dLat).toFixed(4));
    const pLng = Number((seed.lng + s.dLng).toFixed(4));
    return {
      id: `${seed.id}-p${idx + 1}`,
      name: s.name,
      city: seed.name,
      description: s.desc,
      categories: s.cats,
      budgetTier: s.cost === 0 ? 1 : s.cost < 15 ? 2 : 3,
      entryCostUsd: s.cost,
      nativeEntryCostUsd: s.nativeCost,
      visitHours: s.hours,
      lat: pLat,
      lng: pLng,
      hasMetro: seed.hasMetro && Boolean(s.metroLine),
      metroLine: s.metroLine,
      busRoute: s.busRoute,
      restaurants: [
        {
          id: `${seed.id}-p${idx + 1}-r1`,
          name: s.restName,
          cuisine: s.cuisine,
          rating: Number((4.5 + ((idx % 4) * 0.1)).toFixed(1)),
          priceTier: s.mealUsd <= 10 ? 1 : s.mealUsd <= 22 ? 2 : 3,
          avgMealUsd: s.mealUsd,
          walkMinutes: 3 + (idx % 4),
          walkMeters: 210 + (idx % 4) * 80,
          signatureDish: s.dish,
          dietaryTags: [s.mealUsd <= 10 ? 'Budget-Friendly' : 'Local Favorite', 'Walkable'],
          lat: Number((pLat + 0.0016).toFixed(4)),
          lng: Number((pLng + 0.0014).toFixed(4)),
        },
        {
          id: `${seed.id}-p${idx + 1}-r2`,
          name: `${s.name.split(' ')[0]} Courtyard Cafe`,
          cuisine: 'Cafe & Light Plates',
          rating: 4.5,
          priceTier: 1,
          avgMealUsd: Math.max(6, Math.round(s.mealUsd * 0.7)),
          walkMinutes: 4,
          walkMeters: 280,
          signatureDish: 'Artisan Pastry & Iced Brew',
          dietaryTags: ['Vegetarian option', 'Quick Bite'],
          lat: Number((pLat - 0.0014).toFixed(4)),
          lng: Number((pLng + 0.0012).toFixed(4)),
        },
      ],
    };
  });

  const hotels: Hotel[] = seed.hotels.map((h, idx) => ({
    id: `${seed.id}-h${idx + 1}`,
    name: h.name,
    rating: h.rating,
    pricePerNightUsd: h.priceUsd,
    budgetTier: h.tier,
    area: h.area,
    amenities: h.amenities,
    lat: Number((seed.lat + h.dLat).toFixed(4)),
    lng: Number((seed.lng + h.dLng).toFixed(4)),
  }));

  return {
    id: seed.id,
    name: seed.name,
    tagline: seed.tagline,
    categories: seed.categories,
    lat: seed.lat,
    lng: seed.lng,
    hasMetro: seed.hasMetro,
    transitSummary: seed.transitSummary,
    departureHub: seed.departureHub,
    hotels,
    places,
  };
}

export function makeStandardCity(
  id: string,
  name: string,
  tagline: string,
  categories: InterestCategory[],
  lat: number,
  lng: number,
  hasMetro: boolean,
  cuisinePrefix: string,
  nativeDiscountRatio = 1
): CityData {
  const offsets: [number, number][] = [
    [0.012, -0.014],
    [0.022, 0.008],
    [-0.009, 0.019],
    [0.006, 0.026],
    [-0.018, -0.012],
    [0.029, -0.005],
    [-0.022, 0.014],
    [0.014, 0.018],
    [-0.004, -0.025],
    [0.003, 0.004],
  ];
  const templates: { title: string; desc: string; cats: InterestCategory[]; cost: number; hours: number; meal: number }[] = [
    { title: `${name} Old Quarter`, desc: `Historic lanes, heritage architecture, and local shops in ${name}.`, cats: ['culture', 'hidden'], cost: 0, hours: 2, meal: 9 },
    { title: `${name} Central Market`, desc: `Bustling morning food stalls, spices, and regional street eats.`, cats: ['food', 'culture'], cost: 0, hours: 1.5, meal: 7 },
    { title: `${name} Heritage Museum`, desc: `Curated regional art, artifacts, and city history exhibits.`, cats: ['art', 'culture'], cost: 10, hours: 2, meal: 14 },
    { title: `${name} Botanical Park`, desc: `Shaded walking paths, ponds, and city skyline viewpoints.`, cats: ['nature', 'hidden'], cost: 0, hours: 1.5, meal: 11 },
    { title: `${name} Waterfront Promenade`, desc: `Scenic sunset boardwalk with cafes and local performers.`, cats: ['beaches', 'nightlife'], cost: 0, hours: 2, meal: 15 },
    { title: `${name} Hilltop Citadel`, desc: `Panoramic fortress lookout above ${name}.`, cats: ['adventure', 'culture'], cost: 6, hours: 2, meal: 12 },
    { title: `${name} Contemporary Art Hub`, desc: `Indie galleries, murals, and design studios.`, cats: ['art', 'nightlife'], cost: 8, hours: 1.5, meal: 16 },
    { title: `${name} Artisan Alley`, desc: `Craft workshops, tea houses, and quiet courtyards.`, cats: ['hidden', 'food'], cost: 0, hours: 1.5, meal: 10 },
    { title: `${name} Scenic Ridge Trail`, desc: `Easy urban-edge nature trail with fresh air views.`, cats: ['adventure', 'nature'], cost: 0, hours: 2.5, meal: 9 },
    { title: `${name} Night Bazaar`, desc: `Lively evening square with street food and live music.`, cats: ['nightlife', 'food'], cost: 0, hours: 2, meal: 8 },
  ];

  return makeCity({
    id,
    name,
    tagline,
    categories,
    lat,
    lng,
    hasMetro,
    transitSummary: hasMetro
      ? `${name} Metro & City Bus connect all 10 stops within 10–25 min.`
      : `${name} City Bus & walkable lanes connect all 10 stops.`,
    departureHub: {
      name: `${name} Central Station & Airport Express`,
      kind: 'train',
      lat: Number((lat + 0.004).toFixed(4)),
      lng: Number((lng + 0.006).toFixed(4)),
      metroLine: hasMetro ? `${name} Metro Line 1` : undefined,
      busRoute: `${name} Airport Express Bus`,
    },
    spots: templates.map((t, i) => ({
      name: t.title,
      desc: t.desc,
      cats: t.cats,
      cost: t.cost,
      nativeCost: t.cost === 0 ? 0 : Number((t.cost * nativeDiscountRatio).toFixed(2)),
      hours: t.hours,
      dLat: offsets[i][0],
      dLng: offsets[i][1],
      metroLine: hasMetro && i < 7 ? `${name} Metro Line ${1 + (i % 3)}` : undefined,
      busRoute: `${name} Bus #${12 + i * 4}`,
      restName: `${t.title.split(' ')[1] || name} Kitchen`,
      cuisine: `${cuisinePrefix} Dining`,
      dish: `${name} House Special`,
      mealUsd: t.meal,
    })),
    hotels: [
      {
        name: `Grand ${name} Palace Hotel`,
        rating: 4.9,
        priceUsd: 195,
        tier: 4,
        area: 'Central Heritage District',
        amenities: ['Spa', 'Rooftop', 'Breakfast'],
        dLat: 0.004,
        dLng: 0.005,
      },
      {
        name: `${name} Boutique Suites`,
        rating: 4.8,
        priceUsd: 110,
        tier: 3,
        area: 'Old Town',
        amenities: ['Wi-Fi', 'Near Transit', 'Cafe'],
        dLat: -0.005,
        dLng: 0.004,
      },
      {
        name: `Hotel Central ${name}`,
        rating: 4.6,
        priceUsd: 68,
        tier: 2,
        area: 'Market Quarter',
        amenities: ['24h Desk', 'Breakfast', 'Metro Walk'],
        dLat: 0.007,
        dLng: -0.006,
      },
      {
        name: `${name} Nomad Hostel & Rooms`,
        rating: 4.5,
        priceUsd: 32,
        tier: 1,
        area: 'Arts District',
        amenities: ['Budget', 'Social Lounge', 'Lockers'],
        dLat: -0.008,
        dLng: -0.005,
      },
    ],
  });
}

export const CURATED_COUNTRIES: CountryData[] = [
  {
    code: 'JP',
    name: 'Japan',
    flag: '🇯🇵',
    localCurrency: 'JPY',
    usdToLocalRate: 153,
    timezone: 'Asia/Tokyo',
    center: [35.68, 137.5],
    bounds: [
      [33.5, 130.3],
      [43.1, 141.4],
    ],
    avgWeatherC: 18,
    weatherLabel: 'Clear & Crisp',
    hasMetroSystem: true,
    transitNote: 'Dense Metro & JR loops inside major cities; scenic buses & Shinkansen link cities.',
    cities: [
      makeCity({
        id: 'jp-tokyo',
        name: 'Tokyo',
        tagline: 'Neon skylines, ancient shrines & world-class ramen',
        categories: ['culture', 'food', 'art', 'nightlife'],
        lat: 35.6762,
        lng: 139.73,
        hasMetro: true,
        transitSummary: 'Tokyo Metro (Ginza, Hibiya, Chiyoda) links all 10 stops in 8–22 min.',
        departureHub: {
          name: 'Tokyo Station (Shinkansen / Narita Express)',
          kind: 'train',
          lat: 35.6812,
          lng: 139.7671,
          metroLine: 'Marunouchi / JR Yamanote Line',
          busRoute: 'Tokyo Airport Limousine Bus',
        },
        spots: [
          { name: 'Senso-ji Temple & Nakamise', desc: 'Tokyo’s oldest Buddhist temple with lantern-lit market street.', cats: ['culture', 'food'], cost: 0, hours: 2, dLat: 0.0386, dLng: 0.0667, metroLine: 'Ginza Line (Asakusa)', busRoute: 'Toei Bus S-1', restName: 'Yoroiya Ramen', cuisine: 'Tokyo Soy Ramen', dish: 'Yuzu Shoyu Ramen', mealUsd: 9 },
          { name: 'Meiji Jingu & Yoyogi Park', desc: 'Tranquil forested Shinto shrine beside Harajuku.', cats: ['culture', 'nature'], cost: 0, hours: 1.5, dLat: 0.0002, dLng: -0.0307, metroLine: 'Chiyoda Line', busRoute: 'Keio Bus 03', restName: 'Afuri Harajuku', cuisine: 'Yuzu Ramen', dish: 'Yuzu Shio Ramen', mealUsd: 10 },
          { name: 'Tsukiji Outer Market', desc: 'Morning seafood, tamagoyaki, and street food stalls.', cats: ['food', 'culture'], cost: 0, hours: 2, dLat: -0.0107, dLng: 0.0407, metroLine: 'Hibiya Line', busRoute: 'Toei Bus 05', restName: 'Tsukiji Itadori', cuisine: 'Seafood Donburi', dish: 'Kaisen Hitsumabushi', mealUsd: 22 },
          { name: 'teamLab Planets TOKYO', desc: 'Immersive barefoot digital art museum in Toyosu.', cats: ['art', 'nightlife'], cost: 26, hours: 2, dLat: -0.0271, dLng: 0.0598, metroLine: 'Yurakucho Line', busRoute: 'Toei Bus 01', restName: 'Vegan Ramen UZU', cuisine: 'Plant-Based Ramen', dish: 'Kyoto Miso Vegan Ramen', mealUsd: 16 },
          { name: 'Shibuya Crossing & Sky Deck', desc: 'Iconic scramble crossing and 360° city skyline.', cats: ['nightlife', 'art'], cost: 16, hours: 1.5, dLat: -0.0167, dLng: -0.0296, metroLine: 'Ginza / Hanzomon Line', busRoute: 'Hachiko Bus', restName: 'Uobei Shibuya', cuisine: 'Sushi', dish: 'Aburi Salmon Nigiri', mealUsd: 11 },
          { name: 'Yanaka Ginza Old Town', desc: 'Nostalgic 1950s neighborhood with cat-themed alleys.', cats: ['hidden', 'food'], cost: 0, hours: 2, dLat: 0.0514, dLng: 0.0357, metroLine: 'Chiyoda Line (Sendagi)', busRoute: 'Megurin Bus', restName: 'Niku no Suzuki', cuisine: 'Street Croquettes', dish: 'Wagyu Menchi Katsu', mealUsd: 4 },
          { name: 'Ueno Park & Tokyo National Museum', desc: 'Japan’s premier museum complex in a cherry-tree park.', cats: ['art', 'nature'], cost: 7, hours: 2.5, dLat: 0.0427, dLng: 0.0465, metroLine: 'Ginza / Hibiya Line', busRoute: 'Toei Bus 上26', restName: 'Innsyoutei Ueno', cuisine: 'Traditional Kaiseki', dish: 'Bento Lunch Box', mealUsd: 18 },
          { name: 'Shinjuku Gyoen & Omoide Yokocho', desc: 'Serene imperial gardens paired with lantern yakitori alleys.', cats: ['nature', 'nightlife', 'food'], cost: 4, hours: 2.5, dLat: 0.0089, dLng: -0.02, metroLine: 'Marunouchi Line', busRoute: 'Toei Bus 宿75', restName: 'Omoide Yokocho Grill', cuisine: 'Yakitori Skewers', dish: 'Charcoal Chicken Skewers', mealUsd: 12 },
          { name: 'Akihabara Electric Town', desc: 'Retro gaming arcades, anime culture, and electronics.', cats: ['nightlife', 'hidden'], cost: 0, hours: 2, dLat: 0.0222, dLng: 0.0431, metroLine: 'Hibiya / Ginza Line', busRoute: 'Toei Bus 茶51', restName: 'Kanda Matsuya', cuisine: 'Artisan Soba', dish: 'Cold Zaru Soba', mealUsd: 11 },
          { name: 'Kiyosumi-Shirakawa Coffee & Garden', desc: 'Hidden third-wave roastery district and Edo stroll garden.', cats: ['hidden', 'nature'], cost: 1, hours: 2, dLat: 0.0044, dLng: 0.0706, metroLine: 'Hanzomon / Oedo Line', busRoute: 'Toei Bus 業10', restName: 'Arise Coffee Roasters', cuisine: 'Specialty Coffee', dish: 'Single-Origin Pour Over', mealUsd: 7 },
        ],
        hotels: [
          { name: 'Hoshinoya Tokyo', rating: 4.9, priceUsd: 340, tier: 4, area: 'Otemachi', amenities: ['Onsen', 'Tatami', 'Metro Direct'], dLat: 0.012, dLng: 0.034 },
          { name: 'Hotel Graphy Nezu', rating: 4.7, priceUsd: 95, tier: 2, area: 'Yanaka / Ueno', amenities: ['Rooftop', 'Bike Rental', 'Cafe'], dLat: 0.042, dLng: 0.036 },
          { name: 'Shibuya Stream Excel', rating: 4.8, priceUsd: 185, tier: 3, area: 'Shibuya', amenities: ['Metro Linked', 'City View'], dLat: -0.018, dLng: -0.027 },
          { name: 'Nui. Hostel & Bar Lounge', rating: 4.6, priceUsd: 38, tier: 1, area: 'Kuramae', amenities: ['Budget', 'Craft Bar', 'River Walk'], dLat: 0.028, dLng: 0.061 },
        ],
      }),
      makeCity({
        id: 'jp-kyoto',
        name: 'Kyoto',
        tagline: 'Vermilion torii gates, bamboo groves & geisha lanes',
        categories: ['culture', 'nature', 'hidden', 'food'],
        lat: 35.0116,
        lng: 135.7681,
        hasMetro: true,
        transitSummary: 'Kyoto Subway Karasuma/Tozai lines & City Bus reach all 10 stops.',
        departureHub: {
          name: 'Kyoto Station (Shinkansen / Haruka Airport Rail)',
          kind: 'train',
          lat: 34.9858,
          lng: 135.7588,
          metroLine: 'Karasuma Subway Line',
          busRoute: 'Kyoto Station Express Bus',
        },
        spots: [
          { name: 'Fushimi Inari Taisha', desc: 'Thousands of vermilion torii gates winding up Mt. Inari.', cats: ['culture', 'adventure'], cost: 0, hours: 2.5, dLat: -0.0445, dLng: 0.0046, metroLine: 'Keihan / JR Nara Line', busRoute: 'Kyoto Bus 105', restName: 'Vermillion Cafe', cuisine: 'Matcha & Toast', dish: 'Uji Matcha Latte', mealUsd: 10 },
          { name: 'Arashiyama Bamboo Grove', desc: 'Towering emerald bamboo path and river gorge.', cats: ['nature', 'adventure'], cost: 0, hours: 2.5, dLat: 0.0052, dLng: -0.0968, busRoute: 'Kyoto City Bus 28', restName: 'Arashiyama Yoshimura', cuisine: 'Handmade Soba', dish: 'Ten-Zaru Soba', mealUsd: 15 },
          { name: 'Kiyomizu-dera & Higashiyama', desc: 'Wooden hillside temple stage and preserved stone lanes.', cats: ['culture', 'art'], cost: 3, hours: 2, dLat: -0.0167, dLng: 0.0169, busRoute: 'Kyoto City Bus 206', restName: 'Omen Kodai-ji', cuisine: 'Kyoto Udon', dish: 'Sesame Vegetable Udon', mealUsd: 14 },
          { name: 'Nishiki Food Market', desc: 'Five-block covered culinary arcade called Kyoto’s Kitchen.', cats: ['food', 'culture'], cost: 0, hours: 1.5, dLat: -0.0066, dLng: -0.0032, metroLine: 'Karasuma Line (Shijo)', busRoute: 'Kyoto City Bus 5', restName: 'Nishiki Warai', cuisine: 'Kyoto Street Food', dish: 'Yakisoba & Matcha Sweets', mealUsd: 9 },
          { name: 'Gion Hanamikoji & Shirakawa', desc: 'Lantern-lit wooden machiya teahouses along a willow canal.', cats: ['culture', 'nightlife', 'hidden'], cost: 0, hours: 1.5, dLat: -0.0085, dLng: 0.0068, metroLine: 'Keihan Gion-Shijo', busRoute: 'Kyoto City Bus 12', restName: 'Gion Tanto', cuisine: 'Okonomiyaki', dish: 'Kyoto Negiyaki', mealUsd: 13 },
          { name: 'Kinkaku-ji (Golden Pavilion)', desc: 'Gold-leaf Zen temple reflecting over a mirror pond.', cats: ['culture', 'nature'], cost: 3, hours: 1.5, dLat: 0.0278, dLng: -0.0389, busRoute: 'Kyoto City Bus 205', restName: 'Itadaki Kinkakuji', cuisine: 'Japanese Curry', dish: 'Katsu Curry', mealUsd: 10 },
          { name: 'Philosopher’s Path Canal', desc: 'Peaceful stone walkway lined with cherry trees and shrines.', cats: ['nature', 'hidden'], cost: 0, hours: 2, dLat: 0.0149, dLng: 0.0273, busRoute: 'Kyoto City Bus 100', restName: 'Omen Ginkakuji', cuisine: 'Kyoto Udon', dish: 'Signature Dipping Udon', mealUsd: 14 },
          { name: 'Nijo Castle & Gardens', desc: 'Shogunate palace famous for nightingale-chirping floors.', cats: ['culture', 'art'], cost: 8, hours: 2, dLat: 0.0026, dLng: -0.0199, metroLine: 'Tozai Line (Nijojo-mae)', busRoute: 'Kyoto City Bus 9', restName: 'Hafuu Honten', cuisine: 'Yoshoku Cutlet', dish: 'Wagyu Katsu Sandwich', mealUsd: 24 },
          { name: 'Kurama Mountain Trail', desc: 'Cedar forest hike to an outdoor mountain hot spring.', cats: ['adventure', 'nature'], cost: 2, hours: 3, dLat: 0.1066, dLng: 0.0028, metroLine: 'Eizan Rail + Bus', busRoute: 'Kyoto Bus 52', restName: 'Yoshu Soba', cuisine: 'Mountain Soba', dish: 'Hot Wild Vegetable Soba', mealUsd: 9 },
          { name: 'Pontocho Alley', desc: 'Narrow riverside dining lane glowing with paper lanterns.', cats: ['food', 'nightlife'], cost: 0, hours: 2, dLat: -0.0053, dLng: 0.0031, metroLine: 'Tozai Line (Sanjo)', busRoute: 'Kyoto City Bus 4', restName: 'Pontocho Kappa Zushi', cuisine: 'Sushi & Izakaya', dish: 'Kyoto Saba Sushi', mealUsd: 18 },
        ],
        hotels: [
          { name: 'The Ritz-Carlton Kyoto', rating: 4.9, priceUsd: 420, tier: 4, area: 'Kamogawa River', amenities: ['River View', 'Spa', 'Tea Ceremony'], dLat: 0.001, dLng: 0.004 },
          { name: 'Ace Hotel Kyoto', rating: 4.8, priceUsd: 175, tier: 3, area: 'Karasuma Oike', amenities: ['Metro Direct', 'Design', 'Coffee'], dLat: -0.002, dLng: -0.008 },
          { name: 'Hotel Kanra Kyoto', rating: 4.7, priceUsd: 105, tier: 2, area: 'Gojo', amenities: ['Hinoki Tub', 'Metro 2m'], dLat: -0.016, dLng: -0.008 },
          { name: 'Piece Hostel Sanjo', rating: 4.6, priceUsd: 35, tier: 1, area: 'Downtown Sanjo', amenities: ['Budget', 'Breakfast', 'Clean'], dLat: -0.004, dLng: -0.001 },
        ],
      }),
      makeStandardCity('jp-osaka', 'Osaka', 'Street food capital, neon canals & castle park', ['food', 'nightlife', 'culture'], 34.6937, 135.5023, true, 'Osaka Street'),
      makeStandardCity('jp-nara', 'Nara', 'Ancient wooden temples & friendly bowing deer', ['culture', 'nature'], 34.6851, 135.8048, false, 'Nara'),
      makeStandardCity('jp-hiroshima', 'Hiroshima', 'Peace park & floating Miyajima shrine island', ['culture', 'nature', 'hidden'], 34.3853, 132.4553, false, 'Hiroshima'),
      makeStandardCity('jp-sapporo', 'Sapporo', 'Alpine parks, miso ramen & snow-capped peaks', ['food', 'nature', 'adventure'], 43.0618, 141.3545, true, 'Hokkaido'),
      makeStandardCity('jp-fukuoka', 'Fukuoka', 'Harbor yatai food stalls & coastal shrines', ['food', 'beaches', 'nightlife'], 33.5904, 130.4017, true, 'Hakata'),
      makeStandardCity('jp-kanazawa', 'Kanazawa', 'Samurai districts, gold leaf & Kenroku-en garden', ['art', 'culture', 'hidden'], 36.5613, 136.6562, false, 'Kanazawa'),
      makeStandardCity('jp-hakone', 'Hakone', 'Volcanic lake, open-air sculpture & Mt. Fuji views', ['nature', 'art', 'adventure'], 35.2324, 139.1069, false, 'Hakone'),
      makeStandardCity('jp-kamakura', 'Kamakura', 'Giant coastal Buddha, surf beaches & bamboo trails', ['beaches', 'culture'], 35.3192, 139.5467, false, 'Shonan'),
    ],
  },
  {
    code: 'IT',
    name: 'Italy',
    flag: '🇮🇹',
    localCurrency: 'EUR',
    usdToLocalRate: 0.92,
    timezone: 'Europe/Rome',
    center: [42.5, 12.5],
    bounds: [
      [38.1, 8.9],
      [46.6, 15.0],
    ],
    avgWeatherC: 21,
    weatherLabel: 'Sunny & Mild',
    hasMetroSystem: true,
    transitNote: 'Metro A/B/C in Rome, Milan & Naples; trams and regional buses elsewhere.',
    cities: [
      makeCity({
        id: 'it-rome',
        name: 'Rome',
        tagline: 'Ancient amphitheaters, baroque piazzas & trattorias',
        categories: ['culture', 'art', 'food', 'nightlife'],
        lat: 41.8967,
        lng: 12.4822,
        hasMetro: true,
        transitSummary: 'Rome Metro A & B + ATAC buses connect all 10 stops.',
        departureHub: {
          name: 'Roma Termini (High-Speed Rail / Fiumicino Express)',
          kind: 'train',
          lat: 41.9009,
          lng: 12.502,
          metroLine: 'Rome Metro Line A & B',
          busRoute: 'ATAC Airport Shuttle',
        },
        spots: [
          { name: 'Colosseum & Roman Forum', desc: 'Iconic Roman amphitheater and imperial ruins.', cats: ['culture', 'art'], cost: 19, hours: 3, dLat: -0.0065, dLng: 0.01, metroLine: 'Metro Line B (Colosseo)', busRoute: 'ATAC Bus 75', restName: 'Trattoria Luzzi', cuisine: 'Roman Trattoria', dish: 'Carbonara & Carciofi', mealUsd: 14 },
          { name: 'Pantheon & Piazza Navona', desc: '2,000-year-old concrete dome and baroque fountains.', cats: ['culture', 'art'], cost: 5, hours: 1.5, dLat: 0.0019, dLng: -0.0053, metroLine: 'Metro Line A (Spagna)', busRoute: 'ATAC Bus 62', restName: 'Antico Forno Roscioli', cuisine: 'Roman Pizza', dish: 'Pizza Bianca & Mortadella', mealUsd: 8 },
          { name: 'Trastevere Quarter', desc: 'Ivy-draped alleys, gelaterias, and lively piazzas.', cats: ['food', 'hidden', 'nightlife'], cost: 0, hours: 2.5, dLat: -0.0073, dLng: -0.0121, busRoute: 'ATAC Tram 8', restName: 'Supplì Roma', cuisine: 'Roman Street Food', dish: 'Crispy Tomato Supplì', mealUsd: 6 },
          { name: 'Vatican Museums & St. Peter’s', desc: 'Renaissance masterpieces and the Sistine Chapel.', cats: ['art', 'culture'], cost: 22, hours: 3.5, dLat: 0.0098, dLng: -0.0286, metroLine: 'Metro Line A (Ottaviano)', busRoute: 'ATAC Bus 49', restName: 'Pizzarium Bonci', cuisine: 'Gourmet Pizza', dish: 'Potato & Rosemary Slice', mealUsd: 10 },
          { name: 'Villa Borghese Gardens', desc: 'Leafy hilltop park with lake rowboats and gallery.', cats: ['nature', 'art'], cost: 0, hours: 2, dLat: 0.0175, dLng: 0.01, metroLine: 'Metro Line A (Flaminio)', busRoute: 'ATAC Bus 116', restName: 'Casina Valadier', cuisine: 'Park Bistro', dish: 'Sunset Bruschetta', mealUsd: 18 },
          { name: 'Testaccio Food Market', desc: 'Local neighborhood market for pasta and pastries.', cats: ['food', 'hidden'], cost: 0, hours: 1.5, dLat: -0.0199, dLng: -0.0057, metroLine: 'Metro Line B (Piramide)', busRoute: 'ATAC Bus 719', restName: 'Mordi e Vai', cuisine: 'Market Sandwiches', dish: 'Braised Beef Roll', mealUsd: 7 },
          { name: 'Trevi Fountain & Spanish Steps', desc: 'Baroque waterworks and travertine hillside steps.', cats: ['culture', 'nightlife'], cost: 0, hours: 1.5, dLat: 0.0042, dLng: 0.0011, metroLine: 'Metro Line A (Barberini)', busRoute: 'ATAC Bus 85', restName: 'Gelateria Valentino', cuisine: 'Artisan Gelato', dish: 'Pistachio & Hazelnut Cone', mealUsd: 5 },
          { name: 'Castel Sant’Angelo', desc: 'Cylindrical riverside fortress with Tiber views.', cats: ['culture', 'nature'], cost: 14, hours: 1.5, dLat: 0.0064, dLng: -0.0159, busRoute: 'ATAC Bus 40', restName: 'Osteria Nuvolari', cuisine: 'Roman Pasta', dish: 'Cacio e Pepe', mealUsd: 15 },
          { name: 'Aventine Keyhole & Orange Garden', desc: 'Secret garden terrace overlooking St. Peter’s dome.', cats: ['hidden', 'nature'], cost: 0, hours: 1, dLat: -0.0152, dLng: -0.0029, metroLine: 'Metro Line B (Circo Massimo)', busRoute: 'ATAC Bus 81', restName: 'Da Bucatino', cuisine: 'Classic Roman', dish: 'Bucatini all’Amatriciana', mealUsd: 14 },
          { name: 'Campo de’ Fiori Morning Market', desc: 'Open-air flower, cheese, and olive oil square.', cats: ['food', 'culture'], cost: 0, hours: 1.5, dLat: -0.0011, dLng: -0.0101, busRoute: 'ATAC Bus 64', restName: 'Forno Campo de’ Fiori', cuisine: 'Bakery', dish: 'Warm Focaccia', mealUsd: 6 },
        ],
        hotels: [
          { name: 'Hotel Hassler Roma', rating: 4.9, priceUsd: 460, tier: 4, area: 'Spanish Steps', amenities: ['Panoramic View', 'Spa', 'Michelin Dining'], dLat: 0.009, dLng: 0.001 },
          { name: 'Chapter Roma', rating: 4.8, priceUsd: 165, tier: 3, area: 'Regola / Centro', amenities: ['Design', 'Cocktail Bar', 'Walkable'], dLat: -0.003, dLng: -0.007 },
          { name: 'Hotel Santa Maria', rating: 4.7, priceUsd: 118, tier: 2, area: 'Trastevere', amenities: ['Orange Courtyard', 'Breakfast'], dLat: -0.008, dLng: -0.012 },
          { name: 'The RomeHello Hostel', rating: 4.6, priceUsd: 42, tier: 1, area: 'Termini / Repubblica', amenities: ['Budget', 'Metro 3m', 'Kitchen'], dLat: 0.005, dLng: 0.013 },
        ],
      }),
      makeStandardCity('it-florence', 'Florence', 'Renaissance masterpieces, Duomo dome & Tuscan food', ['art', 'culture', 'food'], 43.7696, 11.2558, false, 'Tuscan'),
      makeStandardCity('it-venice', 'Venice', 'Grand Canal gondolas, hidden bridges & lagoon islands', ['culture', 'art', 'hidden'], 45.4408, 12.3155, false, 'Venetian'),
      makeStandardCity('it-milan', 'Milan', 'Gothic cathedral, fashion arcades & aperitivo canals', ['art', 'nightlife', 'food'], 45.4642, 9.19, true, 'Lombard'),
      makeStandardCity('it-naples', 'Naples', 'Birthplace of Neapolitan pizza & bay views', ['food', 'culture', 'hidden'], 40.8518, 14.2681, true, 'Neapolitan'),
      makeStandardCity('it-amalfi', 'Positano & Amalfi', 'Pastel cliffside villages & turquoise coves', ['beaches', 'nature'], 40.6281, 14.485, false, 'Coastal Italian'),
      makeStandardCity('it-cinque', 'Cinque Terre', 'Five colorful fishing harbors linked by cliff trails', ['beaches', 'adventure'], 44.1349, 9.6836, false, 'Ligurian'),
      makeStandardCity('it-bologna', 'Bologna', 'Terracotta porticoes & Italy’s pasta capital', ['food', 'culture', 'hidden'], 44.4949, 11.3426, false, 'Emilian'),
      makeStandardCity('it-verona', 'Verona', 'Roman arena, riverside castles & wine hills', ['culture', 'art'], 45.4384, 10.9916, false, 'Veneto'),
      makeStandardCity('it-palermo', 'Palermo', 'Arab-Norman palaces, street markets & beaches', ['food', 'beaches', 'culture'], 38.1157, 13.3615, false, 'Sicilian'),
    ],
  },
  {
    code: 'TH',
    name: 'Thailand',
    flag: '🇹🇭',
    localCurrency: 'THB',
    usdToLocalRate: 34.5,
    timezone: 'Asia/Bangkok',
    center: [13.75, 100.5],
    bounds: [
      [7.8, 98.2],
      [19.9, 101.2],
    ],
    avgWeatherC: 31,
    weatherLabel: 'Tropical & Warm',
    hasMetroSystem: true,
    hasDualPricing: true,
    transitNote: 'BTS Skytrain & MRT Metro in Bangkok; songthaews & buses in northern/southern cities.',
    cities: [
      makeStandardCity('th-bangkok', 'Bangkok', 'Golden riverside temples, Skytrain & night markets', ['culture', 'food', 'nightlife'], 13.7563, 100.5018, true, 'Bangkok Thai', 0.2),
      makeStandardCity('th-chiangmai', 'Chiang Mai', 'Moat-ringed temples, misty mountains & khao soi', ['culture', 'nature', 'food'], 18.7883, 98.9853, false, 'Northern Thai', 0.2),
      makeStandardCity('th-krabi', 'Krabi', 'Limestone cliffs, emerald lagoons & Railay beaches', ['beaches', 'adventure', 'nature'], 8.0863, 98.9063, false, 'Southern Thai', 0.2),
      makeStandardCity('th-phuket', 'Phuket', 'Old Sino-Portuguese town & Andaman bays', ['beaches', 'nightlife', 'food'], 7.8804, 98.3923, false, 'Phuket', 0.2),
      makeStandardCity('th-ayutthaya', 'Ayutthaya', '14th-century brick temple ruins & river boats', ['culture', 'adventure'], 14.3532, 100.5689, false, 'Central Thai', 0.2),
      makeStandardCity('th-chiangrai', 'Chiang Rai', 'White Temple art & northern tea plantations', ['art', 'nature', 'hidden'], 19.9105, 99.8406, false, 'Lanna', 0.2),
      makeStandardCity('th-samui', 'Koh Samui', 'Coconut-fringed beaches & jungle waterfalls', ['beaches', 'nature'], 9.512, 100.0136, false, 'Island', 0.2),
      makeStandardCity('th-sukhothai', 'Sukhothai', 'Cycling through serene ancient lotus-pond ruins', ['culture', 'hidden'], 17.0056, 99.8264, false, 'Sukhothai', 0.2),
      makeStandardCity('th-kanchanaburi', 'Kanchanaburi', 'Emerald seven-tier waterfalls & river bridges', ['nature', 'adventure'], 14.0228, 99.5328, false, 'River Kwai', 0.2),
      makeStandardCity('th-huahin', 'Hua Hin', 'Breezy royal seaside town & night seafood markets', ['beaches', 'food'], 12.5684, 99.9577, false, 'Coastal Thai', 0.2),
    ],
  },
  {
    code: 'IN',
    name: 'India',
    flag: '🇮🇳',
    localCurrency: 'INR',
    usdToLocalRate: 84.5,
    timezone: 'Asia/Kolkata',
    center: [24.5, 77.2],
    bounds: [
      [15.0, 72.7],
      [30.2, 78.6],
    ],
    avgWeatherC: 26,
    weatherLabel: 'Warm & Bright',
    hasMetroSystem: true,
    hasDualPricing: true,
    transitNote: 'Metro rail in Delhi, Jaipur, Mumbai & Agra; city buses & shuttles elsewhere.',
    cities: [
      makeCity({
        id: 'in-delhi',
        name: 'New Delhi',
        tagline: 'Picnic parks, Mughal history, Chandni Chowk chaat & Violet/Yellow Metro',
        categories: ['culture', 'food', 'nature', 'art'],
        lat: 28.6139,
        lng: 77.209,
        hasMetro: true,
        transitSummary: 'Delhi Metro (Violet & Yellow Lines) + E-Rickshaws link all 10 stops.',
        departureHub: {
          name: 'New Delhi Railway Station / IGI Airport Express',
          kind: 'train',
          lat: 28.6429,
          lng: 77.2191,
          metroLine: 'Yellow & Airport Express Metro',
          busRoute: 'DTC Airport Express',
        },
        spots: [
          { name: 'Sundar Nursery Heritage Park', desc: '90-acre Mughal picnic park with lakes, amphitheater & flower beds.', cats: ['nature', 'hidden'], cost: 3.5, nativeCost: 0.6, hours: 2, dLat: -0.0185, dLng: 0.0365, metroLine: 'JLN Stadium Metro (Violet Line · 10m walk)', busRoute: 'DTC Bus 405', restName: 'Carnatic Cafe', cuisine: 'South Indian', dish: 'Malleshwaram Dosa', mealUsd: 4 },
          { name: 'Humayun’s Tomb', desc: 'UNESCO red-sandstone Mughal garden tomb (inspiration for Taj Mahal).', cats: ['culture', 'art'], cost: 7.1, nativeCost: 0.45, hours: 1.5, dLat: -0.0206, dLng: 0.0417, metroLine: 'JLN Stadium Metro (Violet Line · 8m walk)', busRoute: 'DTC Bus 405', restName: 'Karim’s Nizamuddin', cuisine: 'Mughlai', dish: 'Mutton Burra & Roomali Roti', mealUsd: 6 },
          { name: 'Lodhi Art District & Garden', desc: 'Open-air street murals beside 15th-century tombs & shaded picnic lawns.', cats: ['art', 'nature'], cost: 0, nativeCost: 0, hours: 2, dLat: -0.0221, dLng: 0.0107, metroLine: 'Jor Bagh Metro (Yellow Line · 6m walk)', busRoute: 'DTC Bus 410', restName: 'Khan Chacha', cuisine: 'Kebabs & Rolls', dish: 'Paneer / Chicken Tikka Roll', mealUsd: 3.5 },
          { name: 'India Gate & Kartavya Path', desc: 'Iconic war memorial boulevard great for evening walks & ice cream.', cats: ['culture', 'nightlife'], cost: 0, nativeCost: 0, hours: 1.5, dLat: -0.001, dLng: 0.0205, metroLine: 'Central Secretariat Metro (Yellow/Violet)', busRoute: 'DTC Bus 615', restName: 'Andhra Bhavan Canteen', cuisine: 'South Indian Thali', dish: 'Unlimited Andhra Thali', mealUsd: 3 },
          { name: 'Chandni Chowk & Jama Masjid', desc: 'Bustling 17th-century spice market, Paranthe Wali Gali & street chaat.', cats: ['food', 'culture'], cost: 0, nativeCost: 0, hours: 2.5, dLat: 0.0367, dLng: 0.0213, metroLine: 'Chandni Chowk Metro (Yellow Line · 3m walk)', busRoute: 'DTC Bus 212', restName: 'Natraj Dahi Bhalla', cuisine: 'Street Chaat', dish: 'Dahi Bhalla & Aloo Tikki', mealUsd: 1.5 },
          { name: 'Hauz Khas Village & Deer Park', desc: 'Lakeside medieval ruins, indie cafes, and lively friend hangout spots.', cats: ['nightlife', 'nature', 'hidden'], cost: 0, nativeCost: 0, hours: 2.5, dLat: -0.0605, dLng: -0.0145, metroLine: 'Hauz Khas Metro (Yellow/Magenta · 8m walk)', busRoute: 'DTC Bus 502', restName: 'Social Hauz Khas', cuisine: 'Cafe & Hangout', dish: 'Loaded Fries & Cold Coffee', mealUsd: 6 },
          { name: 'Qutub Minar Complex', desc: '73m sandstone victory tower, iron pillar & carved cloisters.', cats: ['culture', 'adventure'], cost: 7.1, nativeCost: 0.45, hours: 2, dLat: -0.0894, dLng: -0.0235, metroLine: 'Qutab Minar Metro (Yellow Line · 6m walk)', busRoute: 'DTC Bus 505', restName: 'Qutub Institutional Canteen', cuisine: 'North Indian', dish: 'Chole Bhature & Lassi', mealUsd: 2.5 },
          { name: 'Connaught Place & Janpath', desc: 'Georgian colonnade circle for shopping, bookstores & street momos.', cats: ['food', 'nightlife'], cost: 0, nativeCost: 0, hours: 2, dLat: 0.0189, dLng: 0.0105, metroLine: 'Rajiv Chowk Metro (Yellow/Blue Line)', busRoute: 'DTC Bus 181', restName: 'Wenger’s Deli & Bakery', cuisine: 'Bakery & Snacks', dish: 'Veg/Chicken Patty & Shake', mealUsd: 2.5 },
          { name: 'Majnu Ka Tila (Little Tibet)', desc: 'Colorful Tibetan colony by the Yamuna famous for laphing & rooftop cafes.', cats: ['food', 'hidden'], cost: 0, nativeCost: 0, hours: 2, dLat: 0.0875, dLng: 0.0195, metroLine: 'Vidhan Sabha Metro (Yellow Line · 6m auto)', busRoute: 'DTC Bus 106', restName: 'AMA Cafe', cuisine: 'Tibetan & Bakery', dish: 'Apple Cinnamon Pancakes & Thukpa', mealUsd: 4 },
          { name: 'National Rail / Crafts Museum', desc: 'Interactive heritage train rides & outdoor village craft pavilions.', cats: ['art', 'adventure'], cost: 1.2, nativeCost: 0.6, hours: 2, dLat: -0.0285, dLng: -0.0288, metroLine: 'Durgabai Deshmukh / Pragati Maidan Metro', busRoute: 'DTC Bus 620', restName: 'Cafe Lota', cuisine: 'Regional Indian', dish: 'Palak Patta Chaat', mealUsd: 5 },
        ],
        hotels: [
          { name: 'The Claridges New Delhi', rating: 4.9, priceUsd: 165, tier: 4, area: 'Lutyens / Lodhi', amenities: ['Garden Pool', 'Near Jor Bagh Metro'], dLat: -0.013, dLng: 0.008 },
          { name: 'Bloomrooms @ Janpath', rating: 4.7, priceUsd: 58, tier: 2, area: 'Connaught Place', amenities: ['Metro 3m', 'Cafe', 'Clean'], dLat: 0.015, dLng: 0.009 },
          { name: 'Zostel Delhi', rating: 4.6, priceUsd: 18, tier: 1, area: 'New Delhi Station', amenities: ['Budget', 'Rooftop', 'Yellow Metro 2m'], dLat: 0.029, dLng: 0.007 },
          { name: 'The Roseate House', rating: 4.8, priceUsd: 135, tier: 3, area: 'Aerocity', amenities: ['Airport Express Metro', 'Spa'], dLat: -0.062, dLng: -0.088 },
        ],
      }),
      makeStandardCity('in-jaipur', 'Jaipur', 'Pink City palaces, hilltop forts & spice bazaars', ['culture', 'art', 'food'], 26.9124, 75.7873, true, 'Rajasthani', 0.1),
      makeStandardCity('in-agra', 'Agra', 'Taj Mahal sunrise, Agra Fort & Mughlai kitchens', ['culture', 'art'], 27.1767, 78.0081, true, 'Mughlai', 0.1),
      makeStandardCity('in-udaipur', 'Udaipur', 'Marble lake palaces & Aravalli sunset hills', ['culture', 'nature', 'hidden'], 24.5854, 73.7125, false, 'Mewari', 0.1),
      makeStandardCity('in-mumbai', 'Mumbai', 'Art Deco seafront, street vada pav & ferries', ['food', 'nightlife', 'art'], 19.076, 72.8777, true, 'Coastal Indian', 0.1),
      makeStandardCity('in-goa', 'Goa', 'Palm-fringed beaches, Latin quarters & shacks', ['beaches', 'nightlife', 'food'], 15.2993, 74.124, false, 'Goan', 0.1),
      makeStandardCity('in-rishikesh', 'Rishikesh', 'Himalayan foothills, river rafting & cafes', ['adventure', 'nature'], 30.0869, 78.2676, false, 'Himalayan', 0.1),
      makeStandardCity('in-varanasi', 'Varanasi', 'Ancient riverside ghats, evening aarti & silk lanes', ['culture', 'hidden'], 25.3176, 82.9739, false, 'Banarasi', 0.1),
      makeStandardCity('in-kochi', 'Kochi', 'Chinese fishing nets, spice warehouses & backwaters', ['hidden', 'beaches', 'food'], 9.9312, 76.2673, true, 'Kerala', 0.1),
      makeStandardCity('in-bengaluru', 'Bengaluru', 'Botanical gardens, craft breweries & dosa cafes', ['nature', 'food', 'nightlife'], 12.9716, 77.5946, true, 'South Indian', 0.1),
    ],
  },
  {
    code: 'FR',
    name: 'France',
    flag: '🇫🇷',
    localCurrency: 'EUR',
    usdToLocalRate: 0.92,
    timezone: 'Europe/Paris',
    center: [46.6, 2.5],
    bounds: [
      [43.2, -1.6],
      [49.1, 7.4],
    ],
    avgWeatherC: 16,
    weatherLabel: 'Breezy & Clear',
    hasMetroSystem: true,
    transitNote: 'Metro networks in Paris, Lyon & Marseille; trams and buses in coastal/alpine cities.',
    cities: [
      makeStandardCity('fr-paris', 'Paris', 'Louvre, Eiffel Tower, Seine bakeries & Le Marais', ['art', 'culture', 'food', 'nightlife'], 48.8566, 2.3522, true, 'Parisian'),
      makeStandardCity('fr-nice', 'Nice', 'Turquoise Riviera bay, flower market & old town', ['beaches', 'food', 'nature'], 43.7102, 7.262, false, 'Niçoise'),
      makeStandardCity('fr-lyon', 'Lyon', 'Secret traboules & France’s gastronomic capital', ['food', 'hidden', 'culture'], 45.764, 4.8357, true, 'Lyonnais'),
      makeStandardCity('fr-marseille', 'Marseille', 'Old Port & dramatic Calanques limestone fjords', ['beaches', 'adventure', 'nature'], 43.2965, 5.3698, true, 'Provençal'),
      makeStandardCity('fr-chamonix', 'Chamonix', 'Mont Blanc glaciers & high-alpine hiking ridges', ['adventure', 'nature'], 45.9237, 6.8694, false, 'Savoyard'),
      makeStandardCity('fr-bordeaux', 'Bordeaux', '18th-century riverfront, vineyards & canelés', ['food', 'culture', 'art'], 44.8378, -0.5792, false, 'Bordelaise'),
      makeStandardCity('fr-strasbourg', 'Strasbourg', 'Half-timbered Petite France & canal bridges', ['culture', 'hidden'], 48.5734, 7.7521, false, 'Alsatian'),
      makeStandardCity('fr-annecy', 'Annecy', 'Turquoise alpine lake & flower-lined canals', ['nature', 'hidden'], 45.8992, 6.1294, false, 'Alpine'),
      makeStandardCity('fr-montpellier', 'Montpellier', 'Sun-drenched medieval lanes & nearby beaches', ['beaches', 'nightlife'], 43.6108, 3.8767, false, 'Mediterranean'),
      makeStandardCity('fr-colmar', 'Colmar', 'Storybook pastel canals & Alsace wine route', ['hidden', 'art', 'food'], 48.0794, 7.3585, false, 'Alsatian'),
    ],
  },
];

export function generateDynamicCountry(
  name: string,
  center: [number, number],
  bounds: [[number, number], [number, number]],
  countryCode = 'GL'
): CountryData {
  const [lat, lng] = center;
  const latSpan = Math.max(0.4, Math.abs(bounds[1][0] - bounds[0][0]) * 0.25);
  const lngSpan = Math.max(0.4, Math.abs(bounds[1][1] - bounds[0][1]) * 0.25);

  const cityTemplates: {
    label: string;
    tagline: string;
    cats: InterestCategory[];
    dLat: number;
    dLng: number;
    hasMetro: boolean;
  }[] = [
    { label: `${name} Capital`, tagline: 'Historic center, museums & metro', cats: ['culture', 'art', 'food'], dLat: 0, dLng: 0, hasMetro: true },
    { label: `${name} Old Harbor`, tagline: 'Waterfront markets & coastal walks', cats: ['beaches', 'food'], dLat: -0.35, dLng: 0.4, hasMetro: true },
    { label: `${name} Highlands`, tagline: 'Panoramic trails & mountain air', cats: ['adventure', 'nature'], dLat: 0.45, dLng: -0.3, hasMetro: false },
    { label: `${name} Heritage Town`, tagline: 'Cobblestone lanes & artisan crafts', cats: ['culture', 'hidden'], dLat: 0.2, dLng: 0.35, hasMetro: false },
    { label: `${name} Arts Quarter`, tagline: 'Galleries, indie cafes & nightlife', cats: ['art', 'nightlife'], dLat: -0.25, dLng: -0.35, hasMetro: true },
    { label: `${name} Coastal Bay`, tagline: 'Sandy coves & seafood promenade', cats: ['beaches', 'nature'], dLat: -0.5, dLng: 0.15, hasMetro: false },
    { label: `${name} Valley Reserve`, tagline: 'Botanical gardens & river paths', cats: ['nature', 'hidden'], dLat: 0.3, dLng: -0.45, hasMetro: false },
    { label: `${name} Spice Bazaar`, tagline: 'Street food halls & night markets', cats: ['food', 'nightlife'], dLat: 0.15, dLng: 0.18, hasMetro: true },
    { label: `${name} Citadel`, tagline: 'Ancient hilltop fort & sunset views', cats: ['culture', 'adventure'], dLat: 0.4, dLng: 0.2, hasMetro: false },
    { label: `${name} Lake District`, tagline: 'Serene lakeside boardwalks & cafes', cats: ['nature', 'hidden'], dLat: -0.15, dLng: 0.5, hasMetro: false },
  ];

  const cities = cityTemplates.map((ct, idx) =>
    makeStandardCity(
      `dyn-${countryCode}-c${idx + 1}`,
      ct.label,
      ct.tagline,
      ct.cats,
      Number((lat + ct.dLat * latSpan).toFixed(4)),
      Number((lng + ct.dLng * lngSpan).toFixed(4)),
      ct.hasMetro,
      name
    )
  );

  return {
    code: countryCode.toUpperCase(),
    name,
    flag: '🌍',
    localCurrency: 'USD',
    usdToLocalRate: 1,
    timezone: 'UTC',
    center,
    bounds,
    avgWeatherC: 22,
    weatherLabel: 'Live Map Active',
    hasMetroSystem: true,
    transitNote: 'Metro in central hubs; local buses & walking connect all 10 spots per city.',
    cities,
  };
}
