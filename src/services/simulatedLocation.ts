// Posición simulada para probar el modo aventura desde un ordenador, lejos de València.
// Solo la activa el panel de pruebas del modo aventura (que solo existe con el backend local):
// guarda una posición y sustituye `navigator.geolocation` por una que devuelve esa posición y
// avisa a quien la vigile cuando se mueve. Sin la clave en localStorage no hace nada.

const KEY = 'naturemaps:sim-pos'

export interface SimulatedPosition {
  latitude: number
  longitude: number
}

const metersPerDegreeLat = 111_320
const metersPerDegreeLon = 85_000 // a la latitud de València

let current: SimulatedPosition | null = read()
const watchers = new Map<number, PositionCallback>()
const listeners = new Set<() => void>()
let nextWatchId = 1
let installed = false

function read(): SimulatedPosition | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SimulatedPosition>
    if (typeof parsed.latitude === 'number' && typeof parsed.longitude === 'number') return { latitude: parsed.latitude, longitude: parsed.longitude }
  } catch { /* sin almacenamiento o valor roto */ }
  return null
}

function asPosition(position: SimulatedPosition): GeolocationPosition {
  const coords = { latitude: position.latitude, longitude: position.longitude, accuracy: 5, altitude: null, altitudeAccuracy: null, heading: null, speed: null }
  return { coords: { ...coords, toJSON: () => coords } as GeolocationCoordinates, timestamp: Date.now(), toJSON: () => ({ coords, timestamp: Date.now() }) } as GeolocationPosition
}

export const simulatedPosition = (): SimulatedPosition | null => current

/** Para useSyncExternalStore: se llama cuando cambia la posición simulada. */
export function subscribeSimulatedPosition(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Sustituye navigator.geolocation por la versión simulada (una sola vez). */
export function installSimulatedGeolocation(): void {
  if (installed || current === null || typeof navigator === 'undefined') return
  installed = true
  const fake = {
    getCurrentPosition: (success: PositionCallback) => { if (current) setTimeout(() => success(asPosition(current!)), 0) },
    watchPosition: (success: PositionCallback) => {
      const id = nextWatchId++
      watchers.set(id, success)
      if (current) setTimeout(() => success(asPosition(current!)), 0)
      return id
    },
    clearWatch: (id: number) => { watchers.delete(id) },
  }
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: fake })
  const permissions = navigator.permissions
  if (permissions) {
    const query = permissions.query.bind(permissions)
    permissions.query = ((descriptor: PermissionDescriptor) =>
      descriptor.name === 'geolocation' ? Promise.resolve({ state: 'granted', name: 'geolocation', onchange: null } as unknown as PermissionStatus) : query(descriptor)) as typeof permissions.query
  }
}

/** Fija (o quita, con null) la posición simulada y avisa a quien la vigila. */
export function setSimulatedPosition(position: SimulatedPosition | null): void {
  const wasInstalled = installed
  current = position
  try {
    if (position) localStorage.setItem(KEY, JSON.stringify(position))
    else localStorage.removeItem(KEY)
  } catch { /* sin almacenamiento */ }
  if (position === null || (!wasInstalled && position)) {
    // La primera vez (o al quitarla) se recarga: así todas las pantallas empiezan con la geolocalización correcta.
    window.location.reload()
    return
  }
  watchers.forEach((callback) => callback(asPosition(position)))
  listeners.forEach((listener) => listener())
}

/** Mueve la posición simulada: metros hacia el norte y hacia el este. */
export function walkSimulated(northMeters: number, eastMeters: number): void {
  if (!current) return
  setSimulatedPosition({
    latitude: current.latitude + northMeters / metersPerDegreeLat,
    longitude: current.longitude + eastMeters / metersPerDegreeLon,
  })
}
