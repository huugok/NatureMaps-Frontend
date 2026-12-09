import type { RouteDetail, RoutePoint, RouteShape, RouteStop, RouteTheme } from '../../services/routes';

export const MAX_ROUTE_STOPS = 25;
const SAME_COORD_EPS = 1e-6;

export interface RouteDraft {
  name: string;
  stops: RouteStop[];
  description: string;
  theme: RouteTheme | null;
  shape: RouteShape;
}

export type BlockReason = 'name' | 'description' | 'points' | 'maxStops' | 'duplicateAdjacent' | null;

export function createEmptyDraft(): RouteDraft {
  return { name: '', stops: [], description: '', theme: null, shape: 'lineal' };
}

export function draftFromRoute(route: RouteDetail): RouteDraft {
  return {
    name: route.name,
    stops: [...route.stops],
    description: route.description,
    theme: route.theme,
    shape: route.shape,
  };
}

export function stopKey(stop: Pick<RouteStop, 'kind' | 'id'>): string {
  return `${stop.kind}-${stop.id}`;
}

export function routePoints(draft: RouteDraft): RouteStop[] {
  return draft.stops;
}

/** Trazado en línea recta para vista previa sin llamar a Valhalla. */
export function previewPathFor(points: readonly RouteStop[], shape: RouteShape): RoutePoint[] {
  if (points.length < 2) return [];
  const coords = points.map(({ latitude, longitude }) => ({ latitude, longitude }));
  return shape === 'circular' ? [...coords, coords[0]!] : coords;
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

export function blockReason(draft: RouteDraft, options: { requireDescription?: boolean } = {}): BlockReason {
  if (!draft.name.trim()) return 'name';
  if (options.requireDescription && !draft.description.trim()) return 'description';
  if (draft.stops.length < 2) return 'points';
  if (draft.stops.length > MAX_ROUTE_STOPS) return 'maxStops';
  if (hasDuplicateAdjacentCoords(draft.stops)) return 'duplicateAdjacent';
  return null;
}

/** Rellena Inicio, luego Fin, y las siguientes las inserta antes del Fin. */
export function addPoint(draft: RouteDraft, point: RouteStop): RouteDraft {
  const key = stopKey(point);
  if (draft.stops.some((existing) => stopKey(existing) === key)) return draft;
  if (draft.stops.length < 2) {
    return { ...draft, stops: [...draft.stops, point] };
  }
  return {
    ...draft,
    stops: [...draft.stops.slice(0, -1), point, draft.stops[draft.stops.length - 1]!],
  };
}

export function replacePoint(draft: RouteDraft, index: number, point: RouteStop): RouteDraft {
  if (index < 0 || index >= draft.stops.length) return draft;
  const key = stopKey(point);
  if (draft.stops.some((existing, i) => i !== index && stopKey(existing) === key)) return draft;
  const next = [...draft.stops];
  next[index] = point;
  return { ...draft, stops: next };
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
