import { apiGet, apiSend } from './api';
import { isUnreachable } from './offlineError';
import { routeStore } from './offlineRouteStorage';

// Catálogo de rutas botánico-culturales predefinidas (GET /routes del backend).
// El catálogo ya viene calculado y guardado en BD: la ficha pinta el `path`
// tal cual, sin segundas peticiones ni motores de rutas en vivo.

/** Contenido de las paradas de una ruta. */
export type RouteTheme = 'botanica' | 'cultural' | 'mixta' | 'sponsor';

/** Forma que quedó el recorrido: anillo cerrado o línea si la zona no daba
 * para cerrarlo (el generador mantiene la longitud objetivo igualmente). */
export type RouteShape = 'circular' | 'lineal';

/** Categoría de longitud: corta 1–3 km, media 4–7 km, larga 8+ km. */
export type RouteLengthCategory = 'corta' | 'media' | 'larga';

export type RouteStopKind = 'planta' | 'poi' | 'sponsor';

/** Parada del recorrido: planta del inventario o POI cultural. */
export interface RouteStop {
  kind: RouteStopKind;
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  /** Especie del catálogo si la parada es una planta identificada; null en POIs
   * y plantas sin enlazar. Permite abrir su ficha real desde el mapa. */
  speciesId: number | null;
  businessName?: string;
  sponsorLocation?: string;
}

export interface RoutePoint {
  latitude: number;
  longitude: number;
}

/** Tramo de acceso calculado por el backend desde la ubicación al inicio. */
export interface RouteAccess {
  path: RoutePoint[];
  distanceMeters: number;
  durationSeconds: number;
  start: RoutePoint;
}

/** Datos del listado: lo que pinta una tarjeta, sin la geometría. */
export interface RouteSummary {
  id: number;
  name: string;
  theme: RouteTheme;
  shape: RouteShape;
  lengthCategory: RouteLengthCategory;
  distanceMeters: number;
  durationSeconds: number;
  start: RoutePoint;
  description: string;
  stopsCount: number;
  /** 1 = usuario sistema «Predeterminado» (catálogo); id de cuenta en rutas propias. */
  userId: number | null;
  /** Origen de la ruta: catálogo, administración o usuario (editable). */
  origin: 'Predeterminado' | 'Administración' | 'Usuario';
  /** Miniatura resuelta por el backend para el catálogo; null si no hay foto. */
  imageUrl?: string | null;
}

/** Ficha completa: añade paradas en orden y la geometría del recorrido. */
export interface RouteDetail extends RouteSummary {
  stops: RouteStop[];
  path: RoutePoint[];
}

/** Datos editables de una ruta propia. */
export interface RouteEdit {
  name: string;
  theme: RouteTheme;
  shape?: RouteShape;
  description: string;
  stops: RouteStop[];
}

let cachedRouteList: RouteSummary[] | null = null;

export function getCachedRouteList(): RouteSummary[] | null {
  return cachedRouteList;
}

export function invalidateRouteListCache(): void {
  cachedRouteList = null;
}

export async function createRoute(route: RouteEdit): Promise<RouteDetail> {
  const created = await apiSend<RouteDetail>('POST', '/routes', route) as RouteDetail;
  invalidateRouteListCache();
  return created;
}

export async function saveRoute(id: number, changes: RouteEdit): Promise<RouteDetail> {
  const updated = await apiSend<RouteDetail>('PUT', `/routes/${id}`, changes) as RouteDetail;
  invalidateRouteListCache();
  return updated;
}

export async function removeRoute(id: number): Promise<void> {
  await apiSend<null>('DELETE', `/routes/${id}`);
  invalidateRouteListCache();
}

/** Una ficha sin descarga completa no está disponible cuando falla la red. */
export class RouteUnavailableOfflineError extends Error {
  constructor() {
    super('This route is not available offline');
    this.name = 'RouteUnavailableOfflineError';
  }
}

/** Solo metadatos: recordar una tarjeta no descarga su recorrido ni sus fichas. */
function summaryOf(route: RouteSummary): RouteSummary {
  const { id, name, theme, shape, lengthCategory, distanceMeters, durationSeconds, start, description, stopsCount, userId, origin, imageUrl } = route;
  return {
    id,
    name,
    theme,
    shape,
    lengthCategory,
    distanceMeters,
    durationSeconds,
    start,
    description,
    stopsCount,
    userId,
    origin,
    ...(imageUrl !== undefined ? { imageUrl } : {}),
  };
}

/** Listado del catálogo, ordenado por distancia (corta → larga). */
export async function fetchRouteList(signal?: AbortSignal): Promise<RouteSummary[]> {
  try {
    const data = await apiGet<{ total: number; routes: RouteSummary[] }>('/routes', signal);
    cachedRouteList = data.routes;
    await routeStore().saveCatalog(data.routes.map(summaryOf)).catch(() => undefined);
    return data.routes;
  } catch (error) {
    if (!isUnreachable(error)) throw error;
    const store = routeStore();
    const [catalog, records] = await Promise.all([store.catalog(), store.all()]);
    const routes = new Map(catalog.map((route) => [route.id, route]));
    for (const record of records) routes.set(record.routeId, summaryOf(record.packet.route));
    if (routes.size === 0) throw error;
    const sorted = [...routes.values()].sort((a, b) => a.distanceMeters - b.distanceMeters);
    cachedRouteList = sorted;
    return sorted;
  }
}

/** Ficha completa de una ruta, con paradas y recorrido. */
export async function fetchRouteDetail(id: number, signal?: AbortSignal): Promise<RouteDetail> {
  try { return await apiGet<RouteDetail>(`/routes/${id}`, signal); }
  catch (error) {
    if (!isUnreachable(error)) throw error;
    const saved = await routeStore().get(id);
    if (!saved) throw new RouteUnavailableOfflineError();
    return saved.packet.route;
  }
}

/** Cómo llegar al inicio: distancia, tiempo y polilínea de acceso. */
export async function fetchRouteAccess(id: number, from: RoutePoint, signal?: AbortSignal): Promise<RouteAccess> {
  const query = new URLSearchParams({ lat: String(from.latitude), lon: String(from.longitude) });
  return apiGet<RouteAccess>(`/routes/${id}/directions?${query.toString()}`, signal);
}
