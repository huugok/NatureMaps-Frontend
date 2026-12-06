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
export function projectStops(route: DiscoveryRoute, position: Point, heading: number | null, size: { width: number; height: number }, range = OVERLAY_METERS): ProjectedStop[] {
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
    const near = 1 - Math.min(distance, range) / range
    return {
      speciesId: s.speciesId, scientificName: s.scientificName, captured: s.captured, distance, delta,
      x: size.width / 2 + offsetForDelta(delta, size.width),
      y: size.height * (0.46 + 0.32 * near),
      visible: Math.abs(delta) <= FIELD_OF_VIEW / 2 + 8,
    }
  })
}

/** Camino marrón rojizo: dos trazos (borde oscuro y centro claro) que dan aspecto de sendero de tierra. */
function Trail({ d, width, opacity = 1 }: { d: string; width: number; opacity?: number }) {
  return (
    <g fill="none" strokeLinecap="round" opacity={opacity}>
      <path d={d} stroke="#5A2412" strokeWidth={width + 6} opacity="0.55" />
      <path d={d} stroke="#A34A2A" strokeWidth={width} />
      <path d={d} stroke="#D08A5E" strokeWidth={Math.max(2, width / 4)} opacity="0.7" strokeDasharray="1 14" />
    </g>
  )
}

/** Camino de tierra en perspectiva: ancho junto a los pies de la persona y estrecho en la parada. */
function Path({ from, to }: { from: { x: number; y: number }; to: { x: number; y: number } }) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const [w0, w1] = [64, 12]
  const pts = [
    [from.x + (nx * w0) / 2, from.y + (ny * w0) / 2], [to.x + (nx * w1) / 2, to.y + (ny * w1) / 2],
    [to.x - (nx * w1) / 2, to.y - (ny * w1) / 2], [from.x - (nx * w0) / 2, from.y - (ny * w0) / 2],
  ].map(([x, y]) => `${x},${y}`).join(' ')
  return (
    <g>
      <polygon points={pts} fill="#A34A2A" fillOpacity="0.85" stroke="#5A2412" strokeWidth="4" strokeLinejoin="round" />
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#E0A67C" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 18" opacity="0.9" />
    </g>
  )
}

/**
 * Ruta sobre la cámara: un camino marrón rojizo parte de los pies de la persona y lleva a la siguiente parada
 * sin cazar; entre paradas va más fino. En cada parada hay un brillo en el suelo (apagado si ya se cazó).
 * Al acercarse al brillo empieza la caza. Con `glowMeters` el brillo solo aparece a esa distancia; antes se ve un punto marrón.
 */
export function RouteOverlay({ stops, nameOf, width, height, glowMeters = Infinity, range = OVERLAY_METERS }: { stops: ProjectedStop[]; nameOf: (speciesId: number, scientificName: string) => string; width: number; height: number; glowMeters?: number; range?: number }) {
  const next = stops.find((s) => !s.captured)
  const feet = { x: width / 2, y: height * 0.96 }
  // Si la parada queda fuera de la pantalla el camino se inclina hacia ese lado (hay que girar).
  const end = next ? { x: Math.max(24, Math.min(width - 24, next.x)), y: next.y } : null
  const between = stops.slice(1).map((stop, i) => [stops[i], stop] as const).filter(([a, b]) => Math.abs(a.delta) <= 90 && Math.abs(b.delta) <= 90)
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
      {between.map(([a, b]) => <Trail key={`${a.speciesId}-${b.speciesId}`} d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} width={5} opacity={0.8} />)}
      {end && <Path from={feet} to={end} />}
      {stops.filter((s) => s.visible && s.distance > glowMeters).map((s) => (
        <circle key={`dot-${s.speciesId}`} cx={s.x} cy={s.y} r="7" fill="#A34A2A" stroke="#5A2412" strokeWidth="3" />
      ))}
      {stops.filter((s) => s.visible && s.distance <= glowMeters).map((s) => {
        const radius = 10 + 26 * (1 - Math.min(s.distance, range) / range)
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
