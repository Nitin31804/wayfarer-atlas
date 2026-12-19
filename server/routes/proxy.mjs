import { Router } from 'express';
import { getCached, setCached } from '../cache.mjs';

const router = Router();

export function sanitizeOverpassString(input) {
  return String(input || '')
    .replace(/[^\p{L}\p{N}\s'()-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

async function queryOverpassWithFallback(query) {
  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'WayfarerAtlas/1.0 (https://wayfarer-atlas.local)',
          Accept: 'application/json',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(9000),
      });
      if (r.ok) {
        return await r.json();
      }
    } catch {
      // try next mirror
    }
  }
  return null;
}

router.get('/geocode', async (req, res) => {
  const q = String(req.query?.country || '').trim().slice(0, 80);
  if (!q) return res.status(400).json({ error: 'country is required' });
  const cacheKey = `geo-en:${q.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/search?country=${encodeURIComponent(q)}&format=json&limit=1&accept-language=en`,
      { headers: { 'User-Agent': 'WayfarerAtlas/1.0', 'Accept-Language': 'en' } }
    );
    const data = await r.json();
    setCached(cacheKey, data, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(data);
  } catch {
    res.json([]);
  }
});

// Cached Proxy: Free Live FX Rates (Frankfurter / ECB Open Data)
router.get('/fx', async (_req, res) => {
  const cacheKey = 'fx:USD';
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=43200');
    return res.json(cached);
  }
  try {
    const r = await fetch('https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,INR,JPY', {
      headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return res.json({ live: false, rates: null });
    const data = await r.json();
    const payload = { live: true, date: data.date, rates: data.rates };
    setCached(cacheKey, payload, 12 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=43200');
    return res.json(payload);
  } catch {
    return res.json({ live: false, rates: null });
  }
});

// Cached Proxy: International Country Essentials (GitHub open-source mledoze/countries)
let mledozeCountriesCache = null;
router.get('/country-info', async (req, res) => {
  const country = String(req.query?.country || '').trim().slice(0, 80);
  if (!country) return res.status(400).json({ error: 'country is required' });
  const cacheKey = `mledoze-country:${country.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }
  try {
    if (!mledozeCountriesCache) {
      const r = await fetch('https://raw.githubusercontent.com/mledoze/countries/master/countries.json', {
        headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
        signal: AbortSignal.timeout(7000),
      });
      if (r.ok) {
        mledozeCountriesCache = await r.json();
      }
    }
    const list = Array.isArray(mledozeCountriesCache) ? mledozeCountriesCache : [];
    const needle = country.toLowerCase();
    const item =
      list.find((c) => c?.name?.common?.toLowerCase() === needle || c?.name?.official?.toLowerCase() === needle) ||
      list.find((c) => c?.name?.common?.toLowerCase().includes(needle));
    if (!item) return res.json({ found: false });

    const currencies = item.currencies
      ? Object.entries(item.currencies).map(([code, v]) => `${code} (${v?.symbol || code})`)
      : [];
    const languages = item.languages ? Object.values(item.languages).slice(0, 3) : [];
    const callingCode = item.idd?.root ? `${item.idd.root}${(item.idd.suffixes || [])[0] || ''}` : '';
    const leftHandCountries = new Set(['IN', 'JP', 'GB', 'AU', 'TH', 'SG', 'MY', 'ID', 'NZ', 'ZA', 'KE', 'LK', 'NP', 'BD', 'PK']);
    const payload = {
      found: true,
      currencies,
      languages,
      callingCode,
      drivingSide: leftHandCountries.has(item.cca2) ? 'left' : 'right',
      timezone: item.region ? `${item.subregion || item.region}` : '',
    };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(payload);
  } catch {
    return res.json({ found: false });
  }
});

// Cached Proxy: In-App Street View Imagery (KartaView Street + Wikimedia Commons Geosearch)
router.get('/street-view', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng required' });
  }

  const cacheKey = `street-view-v1:${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  const photos = [];
  const [kvRes, wmRes] = await Promise.allSettled([
    fetch(`https://api.kartaview.org/2.0/photo/?lat=${lat}&lng=${lng}&radius=500`, {
      headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
      signal: AbortSignal.timeout(6000),
    }),
    fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=1500&ggsnamespace=6&ggslimit=10&prop=imageinfo&iiprop=url|mime&iiurlwidth=1000&format=json`,
      {
        headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
        signal: AbortSignal.timeout(6000),
      }
    ),
  ]);

  if (kvRes.status === 'fulfilled' && kvRes.value.ok) {
    try {
      const kvData = await kvRes.value.json();
      const items = Array.isArray(kvData?.result?.data) ? kvData.result.data : [];
      for (const item of items.slice(0, 12)) {
        const url = item.imageLthUrl || item.imageProcUrl;
        const thumbUrl = item.imageThUrl || url;
        if (!url) continue;
        photos.push({
          id: `kv-${item.id}`,
          url,
          thumbUrl,
          source: 'KartaView Street',
          heading: item.heading ? Math.round(Number(item.heading)) : undefined,
          shotDate: item.shotDate ? String(item.shotDate).slice(0, 10) : undefined,
          title: item.name ? 'Street-Level View' : undefined,
        });
      }
    } catch {
      // ignore kartaview parse error
    }
  }

  if (wmRes.status === 'fulfilled' && wmRes.value.ok) {
    try {
      const wmData = await wmRes.value.json();
      const pages = wmData?.query?.pages ? Object.values(wmData.query.pages) : [];
      for (const p of pages) {
        const info = p?.imageinfo?.[0];
        const url = info?.thumburl || info?.url;
        const title = String(p?.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '');
        if (!url || !/image\/(jpeg|jpg|png|webp)/i.test(info?.mime || '')) continue;
        if (/(logo|icon|flag|coat_of_arms|map|founder|portrait|tikki)/i.test(title)) continue;
        photos.push({
          id: `wm-${p.pageid}`,
          url,
          thumbUrl: url,
          source: 'Wikimedia Geo',
          title,
        });
      }
    } catch {
      // ignore wikimedia parse error
    }
  }

  const payload = { photos };
  if (photos.length > 0) {
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
  return res.json(payload);
});

// Cached Proxy: Forward Geocode Any City / Starting Place (Photon)
router.get('/geocode-place', async (req, res) => {
  const q = String(req.query?.q || '').trim().slice(0, 100);
  if (!q) return res.status(400).json({ error: 'q is required' });
  const cacheKey = `geo-place:${q.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }
  try {
    const r = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1`,
      { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(5000) }
    );
    const data = await r.json();
    const feat = data?.features?.[0];
    const coords = feat?.geometry?.coordinates;
    if (!feat || !Array.isArray(coords) || coords.length < 2) {
      return res.json({ found: false });
    }
    const payload = {
      found: true,
      label: feat.properties?.city || feat.properties?.name || q,
      country: feat.properties?.country || '',
      lat: coords[1],
      lng: coords[0],
    };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(payload);
  } catch {
    return res.json({ found: false });
  }
});

// Cached Proxy: Reverse Geocode Live GPS Location
router.get('/reverse-geocode', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng required' });
  }
  const cacheKey = `revgeo:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
      { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(6000) }
    );
    const data = await r.json();
    const addr = data?.address || {};
    const label = addr.city || addr.town || addr.state_district || addr.county || addr.state || 'Current Location';
    const payload = { label, country: addr.country || '' };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    return res.json(payload);
  } catch {
    return res.json({ label: 'Current Location', country: '' });
  }
});

// Cached Proxy: Same-Day Picnic Spots within ~55km of Live Location
router.get('/discover-picnic', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng required' });
  }
  const cacheKey = `overpass-picnic-v12:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  try {
    const metroQuery = `[out:json][timeout:6];(
      node["station"="subway"](around:15000,${lat},${lng});
      node["railway"~"station|subway_entrance"](around:15000,${lat},${lng});
    );out body 15;`;

    const picnicQuery = `[out:json][timeout:12];(
      nwr["tourism"~"theme_park|zoo|aquarium|attraction|viewpoint|picnic_site|museum|gallery"](around:45000,${lat},${lng});
      nwr["leisure"~"water_park|amusement_arcade|bowling_alley|trampoline_park|ice_rink|nature_reserve|park|garden"](around:45000,${lat},${lng});
      nwr["historic"~"fort|castle|monument|ruins|memorial"](around:45000,${lat},${lng});
      nwr["natural"~"waterfall|lake|peak|beach"](around:45000,${lat},${lng});
      nwr["amenity"~"cinema|arts_centre|marketplace"](around:30000,${lat},${lng});
      nwr["shop"="mall"](around:30000,${lat},${lng});
    );out center 180;`;

    const foodQuery = `[out:json][timeout:8];(
      nwr["amenity"~"restaurant|cafe|fast_food"](around:15000,${lat},${lng});
    );out center 50;`;

    const [metroData, picnicData, foodData] = await Promise.all([
      queryOverpassWithFallback(metroQuery),
      queryOverpassWithFallback(picnicQuery),
      queryOverpassWithFallback(foodQuery),
    ]);

    const calcDistKm = (lat1, lng1, lat2, lng2) => {
      const R = 6371;
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLng = ((lng2 - lng1) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    const metroElements = (metroData?.elements || []).filter(
      (el) => el.tags?.name && typeof el.lat === 'number' && typeof el.lon === 'number'
    );
    const metroCandidates = metroElements.map((el) => {
      const name = el.tags['name:en'] || el.tags.name;
      const isSubway = el.tags.station === 'subway' || el.tags.railway === 'subway_entrance' || /metro/i.test(name);
      return {
        name: /metro|station/i.test(name) ? name : `${name} Metro Station`,
        lat: el.lat,
        lng: el.lon,
        line: el.tags.line || el.tags.network || (isSubway ? 'Metro Line' : 'Local Rail / Metro'),
        isSubway,
        distKm: calcDistKm(lat, lng, el.lat, el.lon),
      };
    });
    metroCandidates.sort((a, b) => {
      if (a.isSubway !== b.isSubway) return a.isSubway ? -1 : 1;
      return a.distKm - b.distKm;
    });

    if (metroCandidates.length === 0) {
      try {
        const pRes = await fetch(
          `https://photon.komoot.io/api/?q=metro+station&osm_tag=railway:station&lat=${lat}&lon=${lng}&limit=10`,
          {
            headers: { 'User-Agent': 'WayfarerAtlas/1.0' },
            signal: AbortSignal.timeout(5000),
          }
        );
        if (pRes.ok) {
          const pData = await pRes.json();
          for (const f of pData?.features || []) {
            const name = f?.properties?.name;
            const coords = f?.geometry?.coordinates;
            if (!name || !Array.isArray(coords) || coords.length < 2) continue;
            const dKm = calcDistKm(lat, lng, coords[1], coords[0]);
            if (dKm <= 25) {
              metroCandidates.push({
                name: /metro|station/i.test(name) ? name : `${name} Metro Station`,
                lat: coords[1],
                lng: coords[0],
                line: /metro/i.test(name) ? 'Metro Line' : 'Local Rail / Metro',
                isSubway: /metro/i.test(name),
                distKm: dKm,
              });
            }
          }
          metroCandidates.sort((a, b) => {
            if (a.isSubway !== b.isSubway) return a.isSubway ? -1 : 1;
            return a.distKm - b.distKm;
          });
        }
      } catch {
        // ignore photon fallback error
      }
    }

    const nearestMetro = metroCandidates[0]
      ? {
          name: metroCandidates[0].name,
          lat: metroCandidates[0].lat,
          lng: metroCandidates[0].lng,
          line: metroCandidates[0].line,
        }
      : null;

    const elements = (picnicData?.elements || []).filter((el) => {
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      return el.tags?.name && typeof elLat === 'number' && typeof elLon === 'number';
    });
    const foodElements = (foodData?.elements || []).filter((el) => {
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      return el.tags?.name && typeof elLat === 'number' && typeof elLon === 'number';
    });
    const places = [];
    const restaurants = [];
    const seenPlaceNames = new Set();
    const seenRestNames = new Set();
    const boringNameRe = /\b(security|office|block|sector|tower|society|apartments?|residency|enclave|colony|phase|plot|parking|atm|bank|hospital|clinic|medical|blood\s*bank|pharmacy|dispensary|gate|entrance|exit|slide|swing|toilet|washroom|restroom|grave|cemetery|crematorium|end\s*point|endpoint|bus\s*stop|stand|petrol|pump|school|college|coaching)\b/i;
    const genericSingleWordRe = /^(park|garden|lake|pond|temple|mosque|church|museum|waterfall|fort|mall|statue|monument|viewpoint|picnic|park\s*\d+|park\s*[a-z])$/i;
    const funScore = (el, name) => {
      const tag = `${el.tags?.tourism || ''} ${el.tags?.leisure || ''} ${el.tags?.historic || ''} ${el.tags?.natural || ''} ${el.tags?.amenity || ''} ${el.tags?.shop || ''}`.toLowerCase();
      let score = 1;
      if (/water_park|theme_park|zoo|aquarium|amusement_arcade|bowling_alley|trampoline_park|ice_rink/.test(tag)) score += 10;
      else if (/attraction|viewpoint|waterfall|fort|castle|cinema|mall|arts_centre/.test(tag)) score += 7;
      else if (/museum|gallery|nature_reserve|picnic_site|lake|peak|beach|monument/.test(tag)) score += 4;
      if (name.split(/\s+/).length >= 2) score += 2;
      return score;
    };

    const sortedPlaceElements = [...elements]
      .filter((el) => {
        const n = (el.tags['name:en'] || el.tags.name || '').trim();
        return n.length > 3 && !boringNameRe.test(n) && !genericSingleWordRe.test(n);
      })
      .sort((a, b) => funScore(b, b.tags['name:en'] || b.tags.name) - funScore(a, a.tags['name:en'] || a.tags.name));

    for (const el of sortedPlaceElements) {
      const name = (el.tags['name:en'] || el.tags.name).trim();
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (places.length < 40 && !seenPlaceNames.has(name.toLowerCase())) {
        seenPlaceNames.add(name.toLowerCase());
        places.push({
          name,
          lat: elLat,
          lng: elLon,
          tag: el.tags.leisure || el.tags.tourism || el.tags.historic || el.tags.natural || el.tags.amenity || el.tags.shop || 'picnic',
        });
      }
    }
    for (const el of foodElements) {
      const name = (el.tags['name:en'] || el.tags.name).trim();
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (restaurants.length < 30 && !seenRestNames.has(name.toLowerCase())) {
        seenRestNames.add(name.toLowerCase());
        restaurants.push({ name, lat: elLat, lng: elLon, cuisine: el.tags.cuisine || 'Local Cafe / Food' });
      }
    }

    if (places.length < 3) {
      const photonCategories = [
        { q: 'park', tag: 'park' },
        { q: 'garden', tag: 'garden' },
        { q: 'fort', tag: 'fort' },
        { q: 'museum', tag: 'museum' },
        { q: 'lake', tag: 'nature_reserve' },
      ];
      const seenNames = new Set(places.map((p) => p.name.toLowerCase()));
      await Promise.all(
        photonCategories.map(async ({ q, tag }) => {
          try {
            const pRes = await fetch(
              `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${lat}&lon=${lng}&limit=5`,
              { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(4500) }
            );
            if (!pRes.ok) return;
            const pData = await pRes.json();
            for (const f of pData?.features || []) {
              const name = String(f?.properties?.name || '').trim();
              const osmVal = String(f?.properties?.osm_value || '').toLowerCase();
              const coords = f?.geometry?.coordinates;
              if (!name || !Array.isArray(coords) || coords.length < 2) continue;
              if (
                name.length <= 3 ||
                boringNameRe.test(name) ||
                genericSingleWordRe.test(name) ||
                /hospital|clinic|pharmacy|doctors|dentist|bank|atm|fuel|parking|school|college/.test(osmVal)
              ) {
                continue;
              }
              const dKm = calcDistKm(lat, lng, coords[1], coords[0]);
              if (dKm <= 45 && !seenNames.has(name.toLowerCase()) && places.length < 20) {
                seenNames.add(name.toLowerCase());
                places.push({ name, lat: coords[1], lng: coords[0], tag });
              }
            }
          } catch {
            // ignore photon place fallback error
          }
        })
      );
    }

    if (restaurants.length < 4) {
      try {
        const rRes = await fetch(
          `https://photon.komoot.io/api/?q=restaurant&lat=${lat}&lon=${lng}&limit=10`,
          { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(4500) }
        );
        if (rRes.ok) {
          const rData = await rRes.json();
          const seenR = new Set(restaurants.map((r) => r.name.toLowerCase()));
          for (const f of rData?.features || []) {
            const name = f?.properties?.name;
            const coords = f?.geometry?.coordinates;
            if (!name || !Array.isArray(coords) || coords.length < 2) continue;
            const dKm = calcDistKm(lat, lng, coords[1], coords[0]);
            if (dKm <= 30 && !seenR.has(name.toLowerCase()) && restaurants.length < 14) {
              seenR.add(name.toLowerCase());
              restaurants.push({
                name,
                lat: coords[1],
                lng: coords[0],
                cuisine: f?.properties?.osm_value || 'Local Cafe / Food',
              });
            }
          }
        }
      } catch {
        // ignore photon restaurant fallback error
      }
    }

    const payload = { places, restaurants, nearestMetro };
    if (places.length > 0 || nearestMetro) {
      setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
    return res.json(payload);
  } catch {
    return res.json({ places: [], restaurants: [], nearestMetro: null });
  }
});

// Cached Proxy: OSRM Street Routing
router.get('/route', async (req, res) => {
  const profile = req.query?.profile === 'foot' ? 'foot' : 'driving';
  const coords = String(req.query?.coords || '').trim();
  if (!/^-?\d+(\.\d+)?,-?\d+(\.\d+)?(;-?\d+(\.\d+)?,-?\d+(\.\d+)?)+$/.test(coords)) {
    return res.status(400).json({ error: 'invalid coords' });
  }
  const cacheKey = `osrm:${profile}:${coords}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }
  try {
    const r = await fetch(
      `https://router.project-osrm.org/route/v1/${profile}/${coords}?overview=full&geometries=geojson`,
      { signal: AbortSignal.timeout(7000) }
    );
    const data = await r.json();
    setCached(cacheKey, data, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(data);
  } catch {
    res.json({ routes: [] });
  }
});

// Cached Proxy: Real-world Cities in Any Country via OpenStreetMap Overpass API
router.get('/discover-country', async (req, res) => {
  const country = sanitizeOverpassString(req.query?.country);
  if (!country) return res.status(400).json({ error: 'country is required' });

  const cacheKey = `overpass-country:${country.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  try {
    const query = `[out:json][timeout:7];area["name:en"="${country}"]["admin_level"="2"]->.a;(node["place"="city"](area.a););out body 12;`;
    const data = await queryOverpassWithFallback(query);
    if (!data) return res.json({ cities: [] });
    const cities = (data?.elements || [])
      .filter((el) => el.tags?.name && typeof el.lat === 'number' && typeof el.lon === 'number')
      .slice(0, 10)
      .map((el) => ({
        name: el.tags['name:en'] || el.tags.name,
        lat: el.lat,
        lng: el.lon,
      }));
    const payload = { cities };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(payload);
  } catch {
    res.json({ cities: [] });
  }
});

// Cached Proxy: States / Regions in Any Country via Overpass API
router.get('/discover-states', async (req, res) => {
  const country = sanitizeOverpassString(req.query?.country);
  if (!country) return res.status(400).json({ error: 'country is required' });

  const cacheKey = `overpass-states:${country.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  try {
    const query = `[out:json][timeout:8];area["name:en"="${country}"]["admin_level"="2"]->.a;(relation["boundary"="administrative"]["admin_level"="4"](area.a););out tags center 50;`;
    const data = await queryOverpassWithFallback(query);
    if (!data) return res.json({ states: [] });
    const seen = new Set();
    const states = [];
    for (const el of data?.elements || []) {
      const name = el.tags?.['name:en'] || el.tags?.name;
      const lat = el.center?.lat;
      const lng = el.center?.lon;
      if (!name || typeof lat !== 'number' || typeof lng !== 'number') continue;
      if (seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      states.push({ stateName: name, lat, lng });
    }
    states.sort((a, b) => a.stateName.localeCompare(b.stateName));
    const payload = { states };
    if (states.length > 0) {
      setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
    return res.json(payload);
  } catch {
    return res.json({ states: [] });
  }
});

// Cached Proxy: Real-world Places, Hotels, Restaurants & Train/Airport Hub in Any City via Overpass API
router.get('/discover-city', async (req, res) => {
  const lat = Number(req.query?.lat);
  const lng = Number(req.query?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'valid lat and lng are required' });
  }

  const cacheKey = `overpass-city-v6:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.json(cached);
  }

  try {
    const placesQuery = `[out:json][timeout:10];(
      nwr["tourism"~"attraction|museum|gallery|viewpoint|theme_park|zoo"](around:15000,${lat},${lng});
      nwr["historic"~"monument|castle|ruins|memorial|fort"](around:15000,${lat},${lng});
      nwr["leisure"~"water_park|park|garden|nature_reserve"](around:15000,${lat},${lng});
      nwr["shop"="mall"](around:12000,${lat},${lng});
    );out center 120;`;

    const amenitiesQuery = `[out:json][timeout:8];(
      nwr["tourism"~"hotel|hostel|guest_house"](around:8000,${lat},${lng});
      nwr["amenity"~"restaurant|cafe"](around:8000,${lat},${lng});
      node["railway"="station"](around:10000,${lat},${lng});
      node["aeroway"="aerodrome"](around:25000,${lat},${lng});
    );out center 70;`;

    const [placesData, amenitiesData] = await Promise.all([
      queryOverpassWithFallback(placesQuery),
      queryOverpassWithFallback(amenitiesQuery),
    ]);
    if (!placesData && !amenitiesData) return res.json({ places: [], hotels: [], restaurants: [], hub: null });
    const extractValid = (data) =>
      (data?.elements || []).filter((el) => {
        const elLat = el.lat ?? el.center?.lat;
        const elLon = el.lon ?? el.center?.lon;
        return el.tags?.name && typeof elLat === 'number' && typeof elLon === 'number';
      });

    const places = [];
    const hotels = [];
    const restaurants = [];
    const seenNames = new Set();
    let hub = null;

    for (const el of extractValid(placesData)) {
      const name = (el.tags['name:en'] || el.tags.name).trim();
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      const key = name.toLowerCase();
      if (
        name.length > 3 &&
        !/\b(security|office|block|sector|tower|society|apartments?|residency|enclave|colony|phase|plot|parking|atm|bank|hospital|clinic|medical|blood\s*bank|pharmacy|dispensary|gate|entrance|exit|slide|swing|toilet|washroom|restroom|grave|cemetery|crematorium|end\s*point|endpoint|bus\s*stop|stand|petrol|pump|school|college|coaching)\b/i.test(name) &&
        places.length < 40 &&
        !seenNames.has(`p:${key}`)
      ) {
        seenNames.add(`p:${key}`);
        places.push({
          name,
          lat: elLat,
          lng: elLon,
          tag: el.tags.tourism || el.tags.historic || el.tags.leisure || 'culture',
        });
      }
    }

    for (const el of extractValid(amenitiesData)) {
      const name = (el.tags['name:en'] || el.tags.name).trim();
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      const key = name.toLowerCase();
      if (el.tags.tourism && /hotel|hostel|guest_house/.test(el.tags.tourism)) {
        if (hotels.length < 10 && !seenNames.has(`h:${key}`)) {
          seenNames.add(`h:${key}`);
          hotels.push({ name, lat: elLat, lng: elLon, kind: el.tags.tourism });
        }
      } else if (el.tags.amenity && /restaurant|cafe/.test(el.tags.amenity)) {
        if (restaurants.length < 25 && !seenNames.has(`r:${key}`)) {
          seenNames.add(`r:${key}`);
          restaurants.push({ name, lat: elLat, lng: elLon, cuisine: el.tags.cuisine || 'Local Dining' });
        }
      } else if (el.tags.railway === 'station' || el.tags.aeroway === 'aerodrome') {
        if (!hub) hub = { name, lat: elLat, lng: elLon, kind: el.tags.aeroway ? 'airport' : 'train' };
      }
    }

    const payload = { places, hotels, restaurants, hub };
    setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(payload);
  } catch {
    res.json({ places: [], hotels: [], restaurants: [], hub: null });
  }
});

// Cached Photo Resolver Proxy (prevents browser-side Wikimedia 429s via 7-day SQLite cache)
router.get('/photo', async (req, res) => {
  const raw = String(req.query?.q || '').trim().slice(0, 120);
  if (!raw) return res.json({ url: null });
  const cacheKey = `photo:${raw.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached !== null) {
    res.setHeader('Cache-Control', 'public, max-age=604800');
    return res.json(cached);
  }

  const isValid = (u) =>
    Boolean(u) &&
    !/(\.svg|logo|icon|flag|coat_of_arms|stemma|crest|seal|emblem|map_of|blank_map|locator|tallest|chart|diagram|graph)/i.test(u);

  const tryWiki = async (query) => {
    try {
      const r = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=700&format=json`,
        { headers: { 'User-Agent': 'WayfarerAtlas/1.0' }, signal: AbortSignal.timeout(4500) }
      );
      if (!r.ok) return null;
      const d = await r.json();
      const pages = Object.values(d?.query?.pages || {});
      for (const p of pages) {
        const src = p?.thumbnail?.source;
        if (isValid(src)) return src;
      }
      return null;
    } catch {
      return null;
    }
  };

  let url = await tryWiki(raw);
  if (!url) {
    const words = raw.split(/\s+/);
    if (words.length > 2) {
      url = await tryWiki(`${words[0]} ${words[words.length - 1]}`);
    }
  }
  const payload = { url: url || null };
  setCached(cacheKey, payload, url ? 7 * 24 * 60 * 60 * 1000 : 3600_000);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.json(payload);
});

export default router;
