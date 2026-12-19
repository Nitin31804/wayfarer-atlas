import { Router } from 'express';
import { getCached, setCached } from '../cache.mjs';

const router = Router();

let amadeusTokenCache = { token: '', expiresAt: 0 };
async function getAmadeusToken() {
  const id = process.env.AMADEUS_CLIENT_ID;
  const secret = process.env.AMADEUS_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (amadeusTokenCache.token && amadeusTokenCache.expiresAt > Date.now() + 30_000) {
    return amadeusTokenCache.token;
  }
  const host = process.env.AMADEUS_ENV === 'production' ? 'api.amadeus.com' : 'test.api.amadeus.com';
  const r = await fetch(`https://${host}/v1/security/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=client_credentials&client_id=${encodeURIComponent(id)}&client_secret=${encodeURIComponent(secret)}`,
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) return null;
  const data = await r.json();
  amadeusTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in || 1700) * 1000),
  };
  return amadeusTokenCache.token;
}

router.get('/hotels', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng are required' });
  }

  const cacheKey = `amadeus-hotels:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const token = await getAmadeusToken();
    if (!token) return res.json({ live: false, hotels: [] });

    const host = process.env.AMADEUS_ENV === 'production' ? 'api.amadeus.com' : 'test.api.amadeus.com';
    const listRes = await fetch(
      `https://${host}/v1/reference-data/locations/hotels/by-geocode?latitude=${lat}&longitude=${lng}&radius=5&radiusUnit=KM`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000) }
    );
    const listData = await listRes.json();
    const hotelIds = (listData?.data || []).slice(0, 6).map((h) => h.hotelId).filter(Boolean);
    if (hotelIds.length === 0) return res.json({ live: false, hotels: [] });

    const offersRes = await fetch(
      `https://${host}/v3/shopping/hotel-offers?hotelIds=${hotelIds.join(',')}&adults=1`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(7000) }
    );
    const offersData = await offersRes.json();
    const liveHotels = (offersData?.data || []).slice(0, 4).map((item, idx) => {
      const priceTotal = Number(item?.offers?.[0]?.price?.total || 120);
      return {
        id: `amadeus-${item.hotel?.hotelId || idx}`,
        name: item.hotel?.name || 'City Hotel',
        rating: 4.6,
        pricePerNightUsd: Math.round(priceTotal),
        budgetTier: priceTotal < 75 ? 1 : priceTotal < 150 ? 2 : priceTotal < 280 ? 3 : 4,
        area: 'Live Amadeus Offer',
        amenities: ['Live Rate', item?.offers?.[0]?.room?.typeEstimated?.category || 'Standard Room'],
        lat: Number(item.hotel?.latitude || lat),
        lng: Number(item.hotel?.longitude || lng),
      };
    });

    const payload = { live: liveHotels.length > 0, hotels: liveHotels };
    if (payload.live) setCached(cacheKey, payload, 3600_000);
    return res.json(payload);
  } catch {
    return res.json({ live: false, hotels: [] });
  }
});

// Live Transit Schedules via OpenTripPlanner (OTP) or Transitland GTFS API
router.get('/transit', async (req, res) => {
  const fromLat = Number(req.query?.fromLat);
  const fromLng = Number(req.query?.fromLng);
  const toLat = Number(req.query?.toLat);
  const toLng = Number(req.query?.toLng);
  if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
    return res.status(400).json({ error: 'valid coordinates required' });
  }

  const otpUrl = process.env.OTP_URL; // e.g. http://localhost:8080
  if (otpUrl) {
    try {
      const r = await fetch(
        `${otpUrl.replace(/\/$/, '')}/otp/routers/default/plan?fromPlace=${fromLat},${fromLng}&toPlace=${toLat},${toLng}&mode=TRANSIT,WALK&numItineraries=1`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (r.ok) {
        const data = await r.json();
        const itin = data?.plan?.itineraries?.[0];
        if (itin) {
          const transitLeg = (itin.legs || []).find((l) => l.mode !== 'WALK') || itin.legs?.[0];
          return res.json({
            live: true,
            source: 'OpenTripPlanner',
            durationMinutes: Math.max(1, Math.round((itin.duration || 600) / 60)),
            mode: transitLeg?.mode === 'SUBWAY' || transitLeg?.mode === 'RAIL' ? 'metro' : transitLeg?.mode === 'BUS' ? 'bus' : 'walk',
            lineName: transitLeg?.routeShortName || transitLeg?.route || 'GTFS Transit',
          });
        }
      }
    } catch {
      // fall through
    }
  }

  const transitlandKey = process.env.TRANSITLAND_API_KEY;
  if (transitlandKey) {
    try {
      const r = await fetch(
        `https://transit.land/api/v2/rest/routes?lat=${fromLat}&lon=${fromLng}&radius=800&apikey=${encodeURIComponent(transitlandKey)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (r.ok) {
        const data = await r.json();
        const route = data?.routes?.[0];
        if (route) {
          return res.json({
            live: true,
            source: 'Transitland GTFS',
            mode: route.route_type === 1 || route.route_type === 2 ? 'metro' : 'bus',
            lineName: route.route_short_name || route.route_long_name || 'Local GTFS Line',
          });
        }
      }
    } catch {
      // fall through
    }
  }

  return res.json({ live: false });
});

// Serve production static bundle when running in production mode

export default router;
