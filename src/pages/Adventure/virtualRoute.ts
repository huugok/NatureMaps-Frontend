import type { DiscoveryRoute, DiscoveryStop } from '../../services/adventure'

type Point = { latitude: number; longitude: number }

/** Largo medio de un paso al caminar. */
export const STRIDE_METERS = 0.7
/** Distancia a la que aparece el brillo en la ruta virtual: unos 5 pasos. */
export const VIRTUAL_ZONE_METERS = 3.5
/** La primera parada está a unos 10 pasos; las siguientes, a 10 más girando un poco (para probar en casa). */
const LEG_METERS = 7
const BEND_DEGREES = 40

/** Mueve un punto `meters` hacia el rumbo `bearing` (grados, 0 = norte). */
export function moveAlong(from: Point, bearing: number, meters: number): Point {
  const rad = (bearing * Math.PI) / 180
  return {
    latitude: from.latitude + (Math.cos(rad) * meters) / 111_320,
    longitude: from.longitude + (Math.sin(rad) * meters) / 85_000,
  }
}

/**
 * Ruta de prueba para andar por casa: las paradas son plantas reales del catálogo (para que la captura
 * cuente igual), pero su posición es inventada a partir de dónde empieza la persona y hacia dónde mira,
 * así funciona en cualquier habitación. La ruta 1 gira a la derecha en la segunda parada; la 2, a la izquierda.
 */
export function buildVirtualRoute(
  id: string,
  origin: Point,
  heading: number,
  stops: Pick<DiscoveryStop, 'speciesId' | 'scientificName'>[],
  bend: 1 | -1,
): DiscoveryRoute {
  let at = origin
  let bearing = heading
  const placed: DiscoveryStop[] = stops.map((stop, index) => {
    if (index > 0) bearing += BEND_DEGREES * bend
    at = moveAlong(at, bearing, LEG_METERS)
    return { ...stop, captured: false, locationId: null, latitude: at.latitude, longitude: at.longitude }
  })
  return { id, start: origin, stops: placed, captured: 0, total: placed.length, completed: false }
}

/** Estado interno del detector de pasos. */
export interface StepState { low: number; above: boolean; lastStep: number }
export const initialStepState: StepState = { low: 9.8, above: false, lastStep: 0 }

/**
 * Detecta un paso a partir de la aceleración (m/s², con gravedad): se sigue la media lenta y se cuenta un
 * paso cada vez que la aceleración sube por encima de ella más de `THRESHOLD` (0,7, sensible para que cuente andar normal sin trotar) y no hace menos de 300 ms
 * del anterior. Devuelve el nuevo estado y si hubo paso.
 */
const THRESHOLD = 0.7
const MIN_INTERVAL_MS = 300
export function detectStep(state: StepState, magnitude: number, now: number): { state: StepState; step: boolean } {
  const low = state.low + (magnitude - state.low) * 0.1
  const above = magnitude - low > THRESHOLD
  const step = above && !state.above && now - state.lastStep >= MIN_INTERVAL_MS
  return { state: { low, above, lastStep: step ? now : state.lastStep }, step }
}

/** Fotos de plantas reales para la ruta virtual (solo pruebas) con su nombre científico real. */
export const VIRTUAL_PHOTOS = [
  { file: 'planta1.jpg', scientificName: 'Codiaeum variegatum' },
  { file: 'planta2.jpg', scientificName: 'Inula helenium' },
  { file: 'planta3.jpg', scientificName: 'Gazania rigens' },
  { file: 'planta4.jpg', scientificName: 'Adonis annua' },
  { file: 'planta5.jpg', scientificName: 'Ficus elastica' },
  { file: 'planta6.jpg', scientificName: 'Ficus elastica' },
  { file: 'planta7.jpg', scientificName: 'Punica granatum' },
]

/** Fotos propias que sustituyen a la de la ficha también en el catálogo (la misma que sale en la ruta virtual). */
const CATALOG_PHOTOS = new Map([['punica granatum', '/ar-plantas/planta7.jpg']])

/** Foto del catálogo: la propia si hay una para esa especie y, si no, la de la ficha. */
export function catalogPhoto(scientificName: string, fallback: string | undefined): string | undefined {
  return CATALOG_PHOTOS.get(norm(scientificName)) ?? fallback
}

const norm = (name: string) => name.toLowerCase().split(' ').slice(0, 2).join(' ')

/**
 * Foto de cada especie para la ruta virtual: la tuya (public/ar-plantas) si el nombre científico coincide
 * y, si no, la imagen de la propia ficha de la especie (Wikipedia/Commons). Así cada parada se ve como su planta.
 */
export function virtualPhotos(catalog: { id: number; scientificName: string; image?: { url: string } | null }[]): Map<number, string> {
  const own = new Map(VIRTUAL_PHOTOS.map((p) => [norm(p.scientificName), `/ar-plantas/${p.file}`]))
  const photos = new Map<number, string>()
  for (const species of catalog) {
    const url = own.get(norm(species.scientificName)) ?? species.image?.url
    if (url) photos.set(species.id, url)
  }
  return photos
}
