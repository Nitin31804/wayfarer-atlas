const osrmCache = new Map<string, [number, number][]>();

export async function fetchStreetGeometry(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  mode: 'metro' | 'bus' | 'walk' | 'auto'
): Promise<[number, number][] | null> {
  const key = `${fromLat.toFixed(4)},${fromLng.toFixed(4)}->${toLat.toFixed(4)},${toLng.toFixed(4)}:${mode}`;
  if (osrmCache.has(key)) {
    return osrmCache.get(key)!;
  }

  // Metro uses direct rail arcs; Bus & Walk follow real OSRM street geometry
  if (mode === 'metro') return null;

  try {
    const profile = mode === 'walk' ? 'foot' : 'driving';
    const url = `/api/proxy/route?profile=${profile}&coords=${fromLng},${fromLat};${toLng},${toLat}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const coords = data?.routes?.[0]?.geometry?.coordinates as [number, number][] | undefined;
    if (!coords || coords.length < 2) return null;
    const latLngs: [number, number][] = coords.map(([lng, lat]) => [lat, lng]);
    osrmCache.set(key, latLngs);
    return latLngs;
  } catch {
    return null;
  }
}
