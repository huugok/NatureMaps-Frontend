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

export async function fetchNearbyPois(
  { latitude, longitude, radius = 3000, limit = 400, lang = 'es' }: FetchNearbyPoisParams,
  signal?: AbortSignal,
): Promise<NearbyPoi[]> {
  const query = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    radius: String(radius),
    limit: String(limit),
    lang,
    detail: 'lite',
  });
  const data = await apiGet<{ pois?: NearbyPoi[] }>(`/pois/nearby?${query.toString()}`, signal);
  return Array.isArray(data.pois) ? data.pois : [];
}
