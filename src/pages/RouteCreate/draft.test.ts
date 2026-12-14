import { describe, expect, it } from 'vitest';
import type { RouteDetail, RouteStop } from '../../services/routes';
import type { RouteDraft } from './draft';
import {
  addPoint,
  blockReason,
  createEmptyDraft,
  draftFromRoute,
  MAX_ROUTE_STOPS,
  moveItem,
  previewPathFor,
  removeStop,
  replacePoint,
  routePoints,
  themeFor,
} from './draft';

const TORRES: RouteStop = { kind: 'poi', id: 1, name: 'Torres de Serranos', latitude: 39.4792, longitude: -0.3762, speciesId: null };
const PALAU: RouteStop = { kind: 'poi', id: 223, name: 'Palau de la Música', latitude: 39.4661, longitude: -0.3605, speciesId: null };
const NARANJO: RouteStop = { kind: 'planta', id: 101, name: 'Naranjo amargo', latitude: 39.4685, longitude: -0.3642, speciesId: 12 };
const JACARANDA: RouteStop = { kind: 'planta', id: 102, name: 'Jacaranda', latitude: 39.4702, longitude: -0.3698, speciesId: 15 };
const CAFE: RouteStop = { kind: 'sponsor', id: 7, name: 'Café Botánico', latitude: 39.472, longitude: -0.371, speciesId: null };

describe('RouteCreate draft', () => {
  it('bloquea por nombre, descripción (en edición), puntos <2, máximo 25 y coordenadas consecutivas', () => {
    const empty = createEmptyDraft();
    expect(blockReason(empty)).toBe('name');

    const namedOnly = { ...empty, name: 'Mi paseo' };
    expect(blockReason(namedOnly)).toBe('points');
    expect(blockReason(namedOnly, { requireDescription: true })).toBe('description');

    const onePoint = addPoint(namedOnly, TORRES);
    expect(blockReason(onePoint)).toBe('points');

    const twoPoints = addPoint(onePoint, PALAU);
    expect(blockReason(twoPoints)).toBeNull();
    expect(routePoints(twoPoints)).toEqual([TORRES, PALAU]);

    const duplicateAdj: RouteDraft = {
      ...twoPoints,
      stops: [TORRES, { ...NARANJO, latitude: TORRES.latitude, longitude: TORRES.longitude }, PALAU],
    };
    expect(blockReason(duplicateAdj)).toBe('duplicateAdjacent');

    const tooMany: RouteDraft = {
      ...twoPoints,
      stops: Array.from({ length: MAX_ROUTE_STOPS + 1 }, (_, i) => ({
        ...NARANJO,
        id: 1000 + i,
        latitude: 39.4 + i / 1000,
      })),
    };
    expect(blockReason(tooMany)).toBe('maxStops');
  });

  it('addPoint rellena Inicio, Fin e inserta intermedias antes del Fin sin duplicados', () => {
    let draft = createEmptyDraft();
    draft = addPoint(draft, TORRES);
    draft = addPoint(draft, PALAU);
    draft = addPoint(draft, NARANJO);
    draft = addPoint(draft, NARANJO); // duplicado ignorado
    draft = addPoint(draft, JACARANDA);

    expect(routePoints(draft)).toEqual([TORRES, NARANJO, JACARANDA, PALAU]);

    draft = replacePoint(draft, 0, CAFE);
    expect(draft.stops[0]).toEqual(CAFE);
  });

  it('moveItem y removeStop reordenan y eliminan manteniendo el orden exacto', () => {
    let draft: RouteDraft = { ...createEmptyDraft(), stops: [TORRES, NARANJO, JACARANDA, PALAU] };
    draft = { ...draft, stops: moveItem(draft.stops, 2, 1) };
    expect(routePoints(draft)).toEqual([TORRES, JACARANDA, NARANJO, PALAU]);

    draft = removeStop(draft, 1);
    expect(routePoints(draft)).toEqual([TORRES, NARANJO, PALAU]);
  });

  it('previewPathFor cierra anillo en circular y deja abierto en lineal y el borrador inicia en lineal', () => {
    expect(createEmptyDraft().shape).toBe('lineal');
    expect(previewPathFor([TORRES], 'lineal')).toEqual([]);
    expect(previewPathFor([TORRES, PALAU], 'lineal')).toEqual([
      { latitude: TORRES.latitude, longitude: TORRES.longitude },
      { latitude: PALAU.latitude, longitude: PALAU.longitude },
    ]);
    expect(previewPathFor([TORRES, PALAU], 'circular')).toEqual([
      { latitude: TORRES.latitude, longitude: TORRES.longitude },
      { latitude: PALAU.latitude, longitude: PALAU.longitude },
      { latitude: TORRES.latitude, longitude: TORRES.longitude },
    ]);
  });

  it('draftFromRoute precarga una ruta existente conservando su forma y themeFor deduce el tema', () => {
    const existing: RouteDetail = {
      id: 7,
      name: 'Existente',
      theme: 'cultural',
      shape: 'circular',
      lengthCategory: 'corta',
      distanceMeters: 1200,
      durationSeconds: 900,
      start: { latitude: TORRES.latitude, longitude: TORRES.longitude },
      description: 'Descripción',
      stopsCount: 2,
      userId: 2,
      origin: 'Usuario',
      stops: [TORRES, PALAU],
      path: [],
    };
    const loaded = draftFromRoute(existing);
    expect(loaded).toEqual({
      name: 'Existente',
      stops: [TORRES, PALAU],
      description: 'Descripción',
      shape: 'circular',
    });

    expect(themeFor([])).toBe('mixta');
    expect(themeFor([NARANJO, JACARANDA])).toBe('botanica');
    expect(themeFor([TORRES, PALAU])).toBe('cultural');
    expect(themeFor([CAFE])).toBe('sponsor');
    expect(themeFor([TORRES, NARANJO, PALAU])).toBe('mixta');
  });
});
