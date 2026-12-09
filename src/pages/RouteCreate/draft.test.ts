import { describe, expect, it } from 'vitest';
import type { RouteStop } from '../../services/routes';
import type { RouteDraft } from './draft';
import {
  addPoint,
  blockReason,
  createEmptyDraft,
  MAX_ROUTE_STOPS,
  moveItem,
  removeStop,
  routePoints,
  themeFor,
} from './draft';

const TORRES: RouteStop = { kind: 'poi', id: 1, name: 'Torres de Serranos', latitude: 39.4792, longitude: -0.3762, speciesId: null };
const PALAU: RouteStop = { kind: 'poi', id: 223, name: 'Palau de la Música', latitude: 39.4661, longitude: -0.3605, speciesId: null };
const NARANJO: RouteStop = { kind: 'planta', id: 101, name: 'Naranjo amargo', latitude: 39.4685, longitude: -0.3642, speciesId: 12 };
const JACARANDA: RouteStop = { kind: 'planta', id: 102, name: 'Jacaranda', latitude: 39.4702, longitude: -0.3698, speciesId: 15 };
const CAFE: RouteStop = { kind: 'sponsor', id: 7, name: 'Café Botánico', latitude: 39.472, longitude: -0.371, speciesId: null };

describe('RouteCreate draft', () => {
  it('bloquea por nombre, falta de puntos, máximo 25 y coordenadas consecutivas repetidas', () => {
    const empty = createEmptyDraft();
    expect(blockReason(empty)).toBe('name');

    const namedOnly = { ...empty, name: 'Mi paseo' };
    expect(blockReason(namedOnly)).toBe('points');

    const onePoint = addPoint(namedOnly, TORRES);
    expect(blockReason(onePoint)).toBe('points');

    const twoPoints = addPoint(onePoint, PALAU);
    expect(blockReason(twoPoints)).toBeNull();
    expect(routePoints(twoPoints)).toEqual([TORRES, PALAU]);

    const duplicateAdj = {
      ...twoPoints,
      stops: [{ ...NARANJO, latitude: TORRES.latitude, longitude: TORRES.longitude }],
    };
    expect(blockReason(duplicateAdj)).toBe('duplicateAdjacent');

    const tooMany = {
      ...twoPoints,
      stops: Array.from({ length: MAX_ROUTE_STOPS - 1 }, (_, i) => ({
        ...NARANJO,
        id: 1000 + i,
        latitude: 39.4 + i / 1000,
      })),
    };
    expect(blockReason(tooMany)).toBe('maxStops');
  });

  it('addPoint rellena inicio, fin y paradas intermedias sin duplicados', () => {
    let draft = createEmptyDraft();
    draft = addPoint(draft, TORRES);
    draft = addPoint(draft, PALAU);
    draft = addPoint(draft, NARANJO);
    draft = addPoint(draft, NARANJO); // duplicado ignorado
    draft = addPoint(draft, JACARANDA);

    expect(draft.start).toEqual(TORRES);
    expect(draft.end).toEqual(PALAU);
    expect(draft.stops).toEqual([NARANJO, JACARANDA]);
    expect(routePoints(draft)).toEqual([TORRES, NARANJO, JACARANDA, PALAU]);
  });

  it('moveItem y removeStop reordenan y eliminan manteniendo el orden exacto', () => {
    let draft: RouteDraft = { ...createEmptyDraft(), start: TORRES, end: PALAU, stops: [NARANJO, JACARANDA] };
    draft = { ...draft, stops: moveItem(draft.stops, 1, 0) };
    expect(routePoints(draft)).toEqual([TORRES, JACARANDA, NARANJO, PALAU]);

    draft = removeStop(draft, 0);
    expect(routePoints(draft)).toEqual([TORRES, NARANJO, PALAU]);
  });

  it('themeFor deduce botanica, cultural, sponsor o mixta según los puntos', () => {
    expect(themeFor([])).toBe('mixta');
    expect(themeFor([NARANJO, JACARANDA])).toBe('botanica');
    expect(themeFor([TORRES, PALAU])).toBe('cultural');
    expect(themeFor([CAFE])).toBe('sponsor');
    expect(themeFor([TORRES, NARANJO, PALAU])).toBe('mixta');
  });
});
