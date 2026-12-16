import { apiGet } from './api';

/** Punto de interés cercano en formato ligero para mapa y creador de rutas. */
export interface NearbyPoi {
  id: number;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  distance: number;
  source: string;
}

export interface FetchNearbyPoisParams {
  latitude: number;
  longitude: number;
  radius?: number;
  limit?: number;
  lang?: string;
}

const NEARBY_POIS_TTL_MS = 15 * 60 * 1000;
const nearbyPoisCache = new Map<string, { at: number; promise: Promise<NearbyPoi[]> }>();

export function resetNearbyPoisCache(): void {
  nearbyPoisCache.clear();
}

export function fetchNearbyPois(
  { latitude, longitude, radius = 3000, limit = 400, lang = 'es' }: FetchNearbyPoisParams,
  signal?: AbortSignal,
): Promise<NearbyPoi[]> {
  const key = `${latitude.toFixed(4)}:${longitude.toFixed(4)}:${radius}:${limit}:${lang}`;
  const hit = nearbyPoisCache.get(key);
  if (hit && Date.now() - hit.at < NEARBY_POIS_TTL_MS) return hit.promise;
  const query = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    radius: String(radius),
    limit: String(limit),
    lang,
    detail: 'lite',
  });
  const promise = apiGet<{ pois?: NearbyPoi[] }>(`/pois/nearby?${query.toString()}`, signal)
    .then((data) => (Array.isArray(data.pois) ? data.pois : []));
  if (nearbyPoisCache.size >= 50) {
    const oldest = nearbyPoisCache.keys().next().value;
    if (oldest !== undefined) nearbyPoisCache.delete(oldest);
  }
  nearbyPoisCache.set(key, { at: Date.now(), promise });
  promise.catch(() => nearbyPoisCache.delete(key));
  return promise;
}
