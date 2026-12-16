import { beforeEach, describe, expect, it } from 'vitest';
import type { RouteStop } from './routes';
import {
  ACTIVE_ROUTE_STORAGE_KEY,
  APPROACHING_ROUTE_STORAGE_KEY,
  cancelRouteProgress,
  clearRouteProgress,
  deriveRouteProgress,
  finishRouteProgress,
  isRouteInProgress,
  loadActiveRouteProgress,
  loadAllRouteProgress,
  loadApproachingRouteId,
  loadRouteProgress,
  markStopsDiscovered,
  sanitizeRouteProgress,
  saveRouteProgress,
  setApproachingRouteId,
  startRouteProgress,
  stopProgressId,
} from './routeProgress';

const stops: RouteStop[] = [
  { kind: 'planta', id: 1, name: 'Naranjo', latitude: 39.471, longitude: -0.371, speciesId: 10 },
  { kind: 'poi', id: 1, name: 'Fuente', latitude: 39.472, longitude: -0.372, speciesId: null },
  { kind: 'planta', id: 2, name: 'Ficus', latitude: 39.473, longitude: -0.373, speciesId: 11 },
];

describe('routeProgress', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('sanea datos corruptos y mantiene compatibilidad con el formato de NM-19', () => {
    window.localStorage.setItem(ACTIVE_ROUTE_STORAGE_KEY, '{corrupto');
    expect(loadActiveRouteProgress()).toBeNull();

    window.localStorage.setItem(ACTIVE_ROUTE_STORAGE_KEY, JSON.stringify({ routeId: -1, startedAt: 100 }));
    expect(loadActiveRouteProgress()).toBeNull();

    // Formato de NM-19 sin discoveredStopIds ni completed.
    window.localStorage.setItem(ACTIVE_ROUTE_STORAGE_KEY, JSON.stringify({
      routeId: 7, startedAt: 1700000000000, currentStop: 0,
    }));
    expect(loadActiveRouteProgress()).toEqual({
      routeId: 7,
      startedAt: 1700000000000,
      currentStop: 0,
      discoveredStopIds: [],
      completed: false,
      percent: 0,
    });
    expect(sanitizeRouteProgress({ routeId: 3, startedAt: 10, discoveredStopIds: ['planta-1', '', 42, 'planta-1'] })).toEqual({
      routeId: 3,
      startedAt: 10,
      currentStop: 0,
      discoveredStopIds: ['planta-1'],
      completed: false,
      percent: 0,
    });
    expect(sanitizeRouteProgress({ routeId: 3, startedAt: 10, completed: true })).toEqual({
      routeId: 3,
      startedAt: 10,
      currentStop: 0,
      discoveredStopIds: [],
      completed: true,
      percent: 100,
    });
  });

  it('persiste, lee, avanza paradas y recalcula percent con cada parada descubierta', () => {
    const started = startRouteProgress(5, 1000);
    expect(started.percent).toBe(0);
    expect(loadRouteProgress(5)).toEqual(started);

    // Paradas 0 (planta-1) y 1 (poi-1) comparten id numérico 1 pero claves distintas.
    const step1 = markStopsDiscovered(started, stops, [0]);
    expect(step1.discoveredStopIds).toEqual([stopProgressId(stops[0])]);
    expect(step1.currentStop).toBe(1);
    expect(step1.completed).toBe(false);
    expect(step1.percent).toBe(33);

    const derived1 = deriveRouteProgress(step1, stops);
    expect(derived1.discoveredCount).toBe(1);
    expect(derived1.pendingCount).toBe(2);
    expect(derived1.percent).toBe(33);
    expect(derived1.nextStop?.name).toBe('Fuente');
    expect(derived1.stopStates).toEqual(['discovered', 'active', 'pending']);

    const done = markStopsDiscovered(step1, stops, [1, 2]);
    expect(done.completed).toBe(true);
    expect(done.currentStop).toBe(3);
    expect(done.percent).toBe(100);
    saveRouteProgress(done);

    const derivedDone = deriveRouteProgress(loadRouteProgress(5), stops);
    expect(derivedDone.discoveredCount).toBe(3);
    expect(derivedDone.pendingCount).toBe(0);
    expect(derivedDone.percent).toBe(100);
    expect(derivedDone.nextStop).toBeNull();
    expect(derivedDone.stopStates).toEqual(['discovered', 'discovered', 'discovered']);
    expect(loadAllRouteProgress()[5]?.completed).toBe(true);
  });

  it('clearRouteProgress limpia solo la ruta indicada y conserva las demás del catálogo', () => {
    const r1 = markStopsDiscovered(startRouteProgress(1, 100), stops, [0, 1, 2]);
    saveRouteProgress(r1);
    startRouteProgress(2, 200);

    clearRouteProgress(2);
    expect(loadRouteProgress(2)).toBeNull();
    expect(loadActiveRouteProgress()).toBeNull();
    expect(loadRouteProgress(1)?.completed).toBe(true);

    clearRouteProgress(1);
    expect(loadRouteProgress(1)).toBeNull();
  });

  it('persiste y sanea el estado «yendo al inicio» y detecta rutas en curso', () => {
    window.localStorage.setItem(APPROACHING_ROUTE_STORAGE_KEY, 'no-valido');
    expect(loadApproachingRouteId()).toBeNull();

    setApproachingRouteId(2);
    expect(loadApproachingRouteId()).toBe(2);
    expect(isRouteInProgress(2, {}, 2)).toBe(true);
    expect(isRouteInProgress(1, {}, 2)).toBe(false);

    // Al iniciar la ruta se limpia el estado de aproximación y sigue en curso por progreso activo.
    const started = startRouteProgress(2, 500);
    expect(loadApproachingRouteId()).toBeNull();
    expect(isRouteInProgress(2, { 2: started }, null)).toBe(true);

    // Al completarla deja de estar en curso.
    const completed = markStopsDiscovered(started, stops, [0, 1, 2]);
    saveRouteProgress(completed);
    expect(isRouteInProgress(2, { 2: completed }, null)).toBe(false);

    // finishRouteProgress borra solo naturemaps:activeRoute y conserva completed:true en el mapa.
    finishRouteProgress(2);
    expect(loadActiveRouteProgress()).toBeNull();
    expect(loadRouteProgress(2)?.completed).toBe(true);
    expect(loadAllRouteProgress()[2]?.completed).toBe(true);
  });

  it('cancelRouteProgress conserva el progreso parcial y no degrada rutas completadas', () => {
    const started = startRouteProgress(9, 100);
    const partial = markStopsDiscovered(started, stops, [0, 1]);
    saveRouteProgress(partial);
    setApproachingRouteId(9);

    cancelRouteProgress(9);
    expect(loadActiveRouteProgress()).toBeNull();
    expect(loadApproachingRouteId()).toBeNull();
    expect(loadRouteProgress(9)).toEqual({
      ...partial,
      completed: false,
    });

    // Si la ruta ya estaba completada, cancelar la vista no borra ni degrada su estado completado.
    const done = markStopsDiscovered(partial, stops, [2]);
    saveRouteProgress(done);
    finishRouteProgress(9);
    cancelRouteProgress(9);
    expect(loadRouteProgress(9)?.completed).toBe(true);
    expect(loadRouteProgress(9)?.discoveredStopIds).toHaveLength(3);
  });

  it('cancelRouteProgress con 0 paradas descubiertas limpia la entrada del catálogo', () => {
    startRouteProgress(12, 100);
    setApproachingRouteId(12);
    expect(loadRouteProgress(12)).not.toBeNull();

    cancelRouteProgress(12);
    expect(loadActiveRouteProgress()).toBeNull();
    expect(loadApproachingRouteId()).toBeNull();
    expect(loadRouteProgress(12)).toBeNull();
    expect(isRouteInProgress(12, loadAllRouteProgress(), loadApproachingRouteId())).toBe(false);
  });

  it('deriveRouteProgress completa rutas circulares con parada inicial repetida al final', () => {
    const circularStops: RouteStop[] = [stops[0]!, stops[1]!, stops[0]!];
    const started = startRouteProgress(15, 100);
    const done = markStopsDiscovered(started, circularStops, [0, 1]);
    const derived = deriveRouteProgress(done, circularStops);

    expect(derived.totalStops).toBe(3);
    expect(derived.discoveredCount).toBe(3);
    expect(derived.pendingCount).toBe(0);
    expect(derived.percent).toBe(100);
    expect(derived.completed).toBe(true);
    expect(derived.nextStop).toBeNull();
  });
});
