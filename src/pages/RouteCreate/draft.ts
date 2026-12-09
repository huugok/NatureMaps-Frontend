import type { RouteStop, RouteTheme } from '../../services/routes';

export const MAX_ROUTE_STOPS = 25;
const SAME_COORD_EPS = 1e-6;

export interface RouteDraft {
  name: string;
  start: RouteStop | null;
  end: RouteStop | null;
  stops: RouteStop[];
  description: string;
  theme: RouteTheme | null;
}

export type BlockReason = 'name' | 'points' | 'maxStops' | 'duplicateAdjacent' | null;

export function createEmptyDraft(): RouteDraft {
  return { name: '', start: null, end: null, stops: [], description: '', theme: null };
}

export function stopKey(stop: Pick<RouteStop, 'kind' | 'id'>): string {
  return `${stop.kind}-${stop.id}`;
}

export function routePoints(draft: RouteDraft): RouteStop[] {
  return [
    ...(draft.start ? [draft.start] : []),
    ...draft.stops,
    ...(draft.end ? [draft.end] : []),
  ];
}

export function hasDuplicateAdjacentCoords(points: readonly RouteStop[]): boolean {
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    if (
      Math.abs(curr.latitude - prev.latitude) < SAME_COORD_EPS
      && Math.abs(curr.longitude - prev.longitude) < SAME_COORD_EPS
    ) {
      return true;
    }
  }
  return false;
}

export function blockReason(draft: RouteDraft): BlockReason {
  if (!draft.name.trim()) return 'name';
  const points = routePoints(draft);
  if (!draft.start || !draft.end || points.length < 2) return 'points';
  if (points.length > MAX_ROUTE_STOPS) return 'maxStops';
  if (hasDuplicateAdjacentCoords(points)) return 'duplicateAdjacent';
  return null;
}

export function addPoint(draft: RouteDraft, point: RouteStop): RouteDraft {
  const key = stopKey(point);
  if (routePoints(draft).some((existing) => stopKey(existing) === key)) return draft;
  if (!draft.start) return { ...draft, start: point };
  if (!draft.end) return { ...draft, end: point };
  return { ...draft, stops: [...draft.stops, point] };
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) {
    return [...list];
  }
  const next = [...list];
  const [moved] = next.splice(from, 1);
  if (moved !== undefined) next.splice(to, 0, moved);
  return next;
}

export function removeStop(draft: RouteDraft, index: number): RouteDraft {
  return { ...draft, stops: draft.stops.filter((_, i) => i !== index) };
}

export function themeFor(points: readonly RouteStop[]): RouteTheme {
  if (points.length === 0) return 'mixta';
  const kinds = new Set(points.map((point) => point.kind));
  if (kinds.size === 1) {
    const only = points[0]!.kind;
    if (only === 'planta') return 'botanica';
    if (only === 'poi') return 'cultural';
    return 'sponsor';
  }
  return 'mixta';
}
