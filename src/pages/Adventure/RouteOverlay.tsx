import type { DiscoveryRoute } from '../../services/adventure'
import { FIELD_OF_VIEW, angleDelta, bearingBetween, offsetForDelta } from './useHeading'

type Point = { latitude: number; longitude: number }

/** Hasta esta distancia se dibujan las paradas de la ruta sobre la cámara. */
export const OVERLAY_METERS = 120

export function distanceMeters(a: Point, b: Point): number {
  return Math.hypot((b.latitude - a.latitude) * 111_320, (b.longitude - a.longitude) * 85_000)
}

/** La ruta de descubrimiento con alguna parada sin cazar más cerca de la persona (o null si ninguna está a la vista). */
export function nearestRoute(routes: DiscoveryRoute[], position: Point): DiscoveryRoute | null {
  let best: { route: DiscoveryRoute; distance: number } | null = null
  for (const route of routes) {
    for (const stop of route.stops) {
      if (stop.latitude === null || stop.longitude === null) continue
      const distance = distanceMeters(position, { latitude: stop.latitude, longitude: stop.longitude })
      if (distance <= OVERLAY_METERS && (!best || distance < best.distance)) best = { route, distance }
    }
  }
  return best?.route ?? null
}

export interface ProjectedStop {
  speciesId: number
  scientificName: string
  captured: boolean
  distance: number
  /** Grados a la derecha (+) o izquierda (−) de donde apunta la cámara. */
  delta: number
  x: number
  y: number
  visible: boolean
}

/**
 * Coloca cada parada sobre la imagen de la cámara: en horizontal según el rumbo y en vertical según la
 * distancia (lo lejano cerca del horizonte, lo cercano más abajo, como si estuviera en el suelo).
 * Sin brújula se toma como «hacia delante» la parada más cercana, para que se vea algo en un ordenador.
 */
export function projectStops(route: DiscoveryRoute, position: Point, heading: number | null, size: { width: number; height: number }): ProjectedStop[] {
  const located = route.stops.filter((s) => s.latitude !== null && s.longitude !== null)
  const nearest = located.reduce<{ bearing: number; distance: number } | null>((best, s) => {
    const to = { latitude: s.latitude as number, longitude: s.longitude as number }
    const distance = distanceMeters(position, to)
    return !best || distance < best.distance ? { bearing: bearingBetween(position, to), distance } : best
  }, null)
  const facing = heading ?? nearest?.bearing ?? 0
  return located.map((s) => {
    const to = { latitude: s.latitude as number, longitude: s.longitude as number }
    const distance = distanceMeters(position, to)
    const delta = angleDelta(bearingBetween(position, to), facing)
    const near = 1 - Math.min(distance, OVERLAY_METERS) / OVERLAY_METERS
    return {
      speciesId: s.speciesId, scientificName: s.scientificName, captured: s.captured, distance, delta,
      x: size.width / 2 + offsetForDelta(delta, size.width),
      y: size.height * (0.46 + 0.32 * near),
      visible: Math.abs(delta) <= FIELD_OF_VIEW / 2 + 8,
    }
  })
}

/**
 * Ruta sobre la cámara: línea punteada que une las paradas por orden y un brillo en el suelo en cada una
 * (las ya cazadas, apagadas). Al acercarse a unos 20 m de una sin cazar empieza la caza.
 */
export function RouteOverlay({ stops, nameOf }: { stops: ProjectedStop[]; nameOf: (speciesId: number, scientificName: string) => string }) {
  const lines = stops.slice(1).map((stop, i) => [stops[i], stop] as const).filter(([a, b]) => Math.abs(a.delta) <= 90 && Math.abs(b.delta) <= 90)
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
      {lines.map(([a, b]) => (
        <line key={`${a.speciesId}-${b.speciesId}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="white" strokeOpacity="0.75" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
      ))}
      {stops.filter((s) => s.visible).map((s) => {
        const radius = 10 + 26 * (1 - Math.min(s.distance, OVERLAY_METERS) / OVERLAY_METERS)
        return (
          <g key={s.speciesId} opacity={s.captured ? 0.45 : 1}>
            <circle cx={s.x} cy={s.y} r={radius * 1.8} fill={s.captured ? '#B7C9C0' : '#9CFF6B'} opacity="0.28" className={s.captured ? '' : 'adv-zone'} />
            <circle cx={s.x} cy={s.y} r={radius} fill={s.captured ? '#B7C9C0' : '#CFFF9E'} opacity="0.9" />
            <text x={s.x} y={s.y - radius * 1.9 - 4} textAnchor="middle" fill="white" fontSize="14" fontWeight="700" stroke="rgba(0,0,0,0.55)" strokeWidth="3" paintOrder="stroke">{nameOf(s.speciesId, s.scientificName)}</text>
            <text x={s.x} y={s.y + radius * 1.9 + 14} textAnchor="middle" fill="white" fontSize="13" stroke="rgba(0,0,0,0.55)" strokeWidth="3" paintOrder="stroke">{Math.round(s.distance)} m</text>
          </g>
        )
      })}
    </svg>
  )
}
