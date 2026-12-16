import type { RouteStop } from './routes';

// Progreso persistente de rutas (NM-20): único escritor de `naturemaps:activeRoute`
// (compatible con NM-19) y del registro por ruta `naturemaps:routeProgress` para que
// el catálogo conserve el estado «Completada» entre varias rutas.

export const ACTIVE_ROUTE_STORAGE_KEY = 'naturemaps:activeRoute';
export const ROUTE_PROGRESS_STORAGE_KEY = 'naturemaps:routeProgress';
export const APPROACHING_ROUTE_STORAGE_KEY = 'naturemaps:approachingRoute';
export const ROUTE_PROGRESS_EVENT = 'naturemaps-route-progress';

export type StopProgressState = 'discovered' | 'active' | 'pending';

export interface RouteProgress {
  routeId: number;
  startedAt: number;
  currentStop: number;
  discoveredStopIds: string[];
  completed: boolean;
  percent: number;
}

export interface DerivedRouteProgress {
  totalStops: number;
  discoveredCount: number;
  pendingCount: number;
  percent: number;
  nextStopIndex: number;
  nextStop: RouteStop | null;
  completed: boolean;
  stopStates: StopProgressState[];
  discoveredKeys: Set<string>;
}

/** Identificador estable de una parada dentro de una ruta (evita colisión planta/POI). */
export function stopProgressId(stop: Pick<RouteStop, 'kind' | 'id'>): string {
  return `${stop.kind}-${stop.id}`;
}

/** Sanea un valor leído de localStorage; acepta el formato previo de NM-19 sin discoveredStopIds. */
export function sanitizeRouteProgress(raw: unknown): RouteProgress | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const candidate = raw as Record<string, unknown>;
  const routeId = candidate.routeId;
  const startedAt = candidate.startedAt;
  if (typeof routeId !== 'number' || !Number.isInteger(routeId) || routeId <= 0) return null;
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt) || startedAt < 0) return null;

  const rawCurrent = candidate.currentStop;
  const currentStop = typeof rawCurrent === 'number' && Number.isInteger(rawCurrent) && rawCurrent >= 0
    ? rawCurrent
    : 0;

  const discoveredSet = new Set<string>();
  if (Array.isArray(candidate.discoveredStopIds)) {
    for (const item of candidate.discoveredStopIds) {
      if (typeof item === 'string' && item.trim().length > 0) discoveredSet.add(item);
    }
  }

  const completed = candidate.completed === true;
  const rawPercent = candidate.percent;
  const percent = typeof rawPercent === 'number' && Number.isFinite(rawPercent)
    ? Math.min(100, Math.max(0, Math.round(rawPercent)))
    : completed ? 100 : 0;
  return {
    routeId,
    startedAt,
    currentStop,
    discoveredStopIds: [...discoveredSet],
    completed,
    percent,
  };
}

function readAllMap(): Record<string, RouteProgress> {
  try {
    const stored = window.localStorage.getItem(ROUTE_PROGRESS_STORAGE_KEY);
    if (!stored) return {};
    const parsed: unknown = JSON.parse(stored);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const result: Record<string, RouteProgress> = {};
    for (const value of Object.values(parsed as Record<string, unknown>)) {
      const clean = sanitizeRouteProgress(value);
      if (clean) result[String(clean.routeId)] = clean;
    }
    return result;
  } catch {
    return {};
  }
}

function writeAllMap(map: Record<string, RouteProgress>): boolean {
  try {
    window.localStorage.setItem(ROUTE_PROGRESS_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

function notifyProgressChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ROUTE_PROGRESS_EVENT));
  }
}

/** Carga la ruta activa guardada en `naturemaps:activeRoute`, saneando datos corruptos. */
export function loadActiveRouteProgress(): RouteProgress | null {
  try {
    const stored = window.localStorage.getItem(ACTIVE_ROUTE_STORAGE_KEY);
    if (!stored) return null;
    return sanitizeRouteProgress(JSON.parse(stored));
  } catch {
    return null;
  }
}

/** Carga el progreso guardado de una ruta concreta (activa o en el registro del catálogo). */
export function loadRouteProgress(routeId: number): RouteProgress | null {
  const active = loadActiveRouteProgress();
  if (active && active.routeId === routeId) return active;
  return readAllMap()[String(routeId)] ?? null;
}

/** Carga todo el progreso guardado indexado por id de ruta (para el catálogo). */
export function loadAllRouteProgress(): Record<number, RouteProgress> {
  const result: Record<number, RouteProgress> = {};
  for (const progress of Object.values(readAllMap())) {
    result[progress.routeId] = progress;
  }
  const active = loadActiveRouteProgress();
  if (active) result[active.routeId] = active;
  return result;
}

/** Persiste el progreso de una ruta como activa y en el registro del catálogo. */
export function saveRouteProgress(
  progress: Omit<RouteProgress, 'percent'> & { percent?: number },
): boolean {
  const clean = sanitizeRouteProgress(progress);
  if (!clean) return false;
  let saved = false;
  try {
    window.localStorage.setItem(ACTIVE_ROUTE_STORAGE_KEY, JSON.stringify(clean));
    saved = true;
  } catch {
    saved = false;
  }
  const map = readAllMap();
  map[String(clean.routeId)] = clean;
  const mapSaved = writeAllMap(map);
  notifyProgressChange();
  return saved && mapSaved;
}

/** Lee el id de la ruta hacia cuyo inicio se dirige el usuario («Ir a la ruta»). */
export function loadApproachingRouteId(): number | null {
  try {
    const raw = window.localStorage.getItem(APPROACHING_ROUTE_STORAGE_KEY);
    if (!raw) return null;
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

/** Marca o limpia la ruta a la que el usuario está yendo («Ir a la ruta»). */
export function setApproachingRouteId(routeId: number | null): boolean {
  let ok = true;
  try {
    if (routeId === null) {
      window.localStorage.removeItem(APPROACHING_ROUTE_STORAGE_KEY);
    } else if (Number.isInteger(routeId) && routeId > 0) {
      window.localStorage.setItem(APPROACHING_ROUTE_STORAGE_KEY, String(routeId));
    } else {
      return false;
    }
  } catch {
    ok = false;
  }
  notifyProgressChange();
  return ok;
}

/** Devuelve si una ruta está en curso (yendo al inicio o con seguimiento activo). */
export function isRouteInProgress(
  routeId: number,
  progressByRoute: Record<number, RouteProgress>,
  approachingRouteId: number | null,
): boolean {
  if (approachingRouteId === routeId) return true;
  const progress = progressByRoute[routeId];
  return progress !== undefined && !progress.completed;
}

/** Crea y guarda el estado inicial de una ruta recién iniciada o reiniciada. */
export function startRouteProgress(routeId: number, startedAt = Date.now()): RouteProgress {
  const initial: RouteProgress = {
    routeId,
    startedAt,
    currentStop: 0,
    discoveredStopIds: [],
    completed: false,
    percent: 0,
  };
  try {
    window.localStorage.removeItem(APPROACHING_ROUTE_STORAGE_KEY);
  } catch { /* modo privado */ }
  saveRouteProgress(initial);
  return initial;
}

/**
 * Cierra la sesión activa de seguimiento tras completar una ruta: conserva el
 * registro con `completed: true` en `naturemaps:routeProgress` y borra solo
 * `naturemaps:activeRoute` (y la aproximación si coincide).
 */
export function finishRouteProgress(routeId: number): boolean {
  const existing = loadRouteProgress(routeId);
  let ok = true;
  if (existing) {
    const map = readAllMap();
    map[String(routeId)] = { ...existing, completed: true, percent: 100 };
    if (!writeAllMap(map)) ok = false;
  }
  try {
    const active = loadActiveRouteProgress();
    if (active && active.routeId === routeId) {
      window.localStorage.removeItem(ACTIVE_ROUTE_STORAGE_KEY);
    }
    if (loadApproachingRouteId() === routeId) {
      window.localStorage.removeItem(APPROACHING_ROUTE_STORAGE_KEY);
    }
  } catch {
    ok = false;
  }
  notifyProgressChange();
  return ok;
}

/**
 * Cancela/pausa la sesión activa de seguimiento o aproximación sin perder el progreso
 * parcial ya descubierto: conserva en `naturemaps:routeProgress` el registro con
 * `completed: false` y `discoveredStopIds` intactos (no degrada rutas ya completadas)
 * y elimina solo `naturemaps:activeRoute` y `naturemaps:approachingRoute`.
 */
export function cancelRouteProgress(routeId: number): boolean {
  const existing = loadRouteProgress(routeId);
  let ok = true;
  if (existing && !existing.completed) {
    const map = readAllMap();
    if (existing.discoveredStopIds.length === 0) {
      if (String(routeId) in map) {
        delete map[String(routeId)];
        if (!writeAllMap(map)) ok = false;
      }
    } else {
      map[String(routeId)] = { ...existing, completed: false };
      if (!writeAllMap(map)) ok = false;
    }
  }
  try {
    const active = loadActiveRouteProgress();
    if (active && active.routeId === routeId) {
      window.localStorage.removeItem(ACTIVE_ROUTE_STORAGE_KEY);
    }
    if (loadApproachingRouteId() === routeId) {
      window.localStorage.removeItem(APPROACHING_ROUTE_STORAGE_KEY);
    }
  } catch {
    ok = false;
  }
  notifyProgressChange();
  return ok;
}

/** Borra el progreso guardado de una ruta (reinicio desde catálogo o ficha). */
export function clearRouteProgress(routeId: number): boolean {
  let ok = true;
  try {
    const active = loadActiveRouteProgress();
    if (active && active.routeId === routeId) {
      window.localStorage.removeItem(ACTIVE_ROUTE_STORAGE_KEY);
    }
    if (loadApproachingRouteId() === routeId) {
      window.localStorage.removeItem(APPROACHING_ROUTE_STORAGE_KEY);
    }
  } catch {
    ok = false;
  }
  const map = readAllMap();
  if (String(routeId) in map) {
    delete map[String(routeId)];
    if (!writeAllMap(map)) ok = false;
  }
  notifyProgressChange();
  return ok;
}

/**
 * Fuente única de verdad para contadores, siguiente parada, completado y estado visual
 * de cada nodo a partir del progreso persistido y las paradas reales de la ruta.
 */
export function deriveRouteProgress(
  progress: RouteProgress | null,
  stops: RouteStop[],
): DerivedRouteProgress {
  const totalStops = stops.length;
  const rawDiscovered = new Set(progress?.discoveredStopIds ?? []);
  const discoveredKeys = new Set<string>();
  for (const stop of stops) {
    const key = stopProgressId(stop);
    if (rawDiscovered.has(key)) discoveredKeys.add(key);
  }

  const nextStopIndex = stops.findIndex((stop) => !discoveredKeys.has(stopProgressId(stop)));
  const discoveredCount = stops.reduce(
    (count, stop) => (discoveredKeys.has(stopProgressId(stop)) ? count + 1 : count),
    0,
  );
  const pendingCount = Math.max(0, totalStops - discoveredCount);
  const completed = totalStops > 0 ? discoveredCount >= totalStops : Boolean(progress?.completed);
  const percent = totalStops > 0 ? Math.round((discoveredCount / totalStops) * 100) : completed ? 100 : 0;

  const stopStates: StopProgressState[] = stops.map((stop, index) => {
    if (discoveredKeys.has(stopProgressId(stop))) return 'discovered';
    if (index === nextStopIndex) return 'active';
    return 'pending';
  });

  return {
    totalStops,
    discoveredCount,
    pendingCount,
    percent,
    nextStopIndex,
    nextStop: nextStopIndex >= 0 ? stops[nextStopIndex] : null,
    completed,
    stopStates,
    discoveredKeys,
  };
}

/** Marca uno o más índices de parada como descubiertos y recalcula currentStop y completed. */
export function markStopsDiscovered(
  progress: RouteProgress,
  stops: RouteStop[],
  indices: number[],
): RouteProgress {
  const nextKeys = new Set(progress.discoveredStopIds);
  let added = false;
  for (const index of indices) {
    const stop = stops[index];
    if (!stop) continue;
    const key = stopProgressId(stop);
    if (!nextKeys.has(key)) {
      nextKeys.add(key);
      added = true;
    }
  }

  const candidate: RouteProgress = {
    ...progress,
    discoveredStopIds: [...nextKeys],
  };
  const derived = deriveRouteProgress(candidate, stops);
  const nextCurrent = derived.nextStopIndex >= 0 ? derived.nextStopIndex : stops.length;
  const nextPercent = derived.percent;
  if (
    !added &&
    nextCurrent === progress.currentStop &&
    derived.completed === progress.completed &&
    nextPercent === progress.percent
  ) {
    return progress;
  }
  return {
    ...candidate,
    currentStop: nextCurrent,
    completed: derived.completed,
    percent: nextPercent,
  };
}
