import { API_URL } from './api'
import { AuthError } from './auth'

// Modo aventura contra el backend (/aventura/*). Va con la cookie de sesión
// (`credentials: 'include'`), igual que los servicios de acceso.

export type TitleForm = 'ella' | 'el' | 'neutro'
export type RewardType = 'title' | 'frame' | 'background' | 'melody'
export type MissionPeriod = 'diaria' | 'semanal' | 'aventurero'
export type AchievementCategory = 'exploracion' | 'coleccion' | 'constancia' | 'distancia'

export interface AdventureProfile {
  country: string
  birthDate: string
  titleForm: TitleForm
  applied: Record<RewardType, string | null>
  guideSeen: boolean
}

export interface Achievement {
  id: string
  category: AchievementCategory
  progress: number
  goal: number
  unlocked: boolean
  reward: string
  /** Depende de la caza de especies (NM-29), que aún no está. */
  pending: boolean
}

export interface Mission {
  id: string
  period: MissionPeriod
  progress: number
  goal: number
  xp: number
  icon: 'leaf' | 'star' | 'route' | 'book'
  completed: boolean
  claimed: boolean
  pending: boolean
}

export interface Reward {
  id: string
  type: RewardType
  unlocked: boolean
  achievement: string | null
  level: number | null
}

export interface AdventureState {
  profile: AdventureProfile | null
  xp: number
  level: number
  xpInLevel: number
  xpForNext: number
  achievements: Achievement[]
  missions: Mission[]
  rewards: Reward[]
  capturesEnabled: boolean
  /** Sobres y semillas de la caza con zona brillante (NM-29). */
  seeds?: Seeds
  /** El backend local tiene herramientas de prueba (solo con npm run dev:local). */
  testTools?: boolean
}

export interface Seeds {
  /** Ya ha ganado algún sobre: la caza con semillas está disponible. */
  unlocked: boolean
  packs: number
  /** De los sobres sin abrir, cuántos son bolsitas de 3 semillas (el resto, sobres de 5). */
  bags?: number
  seeds: number
  perHunt: number
}

export interface EventResult {
  recorded: boolean
  xp: number
  newAchievements: string[]
  state: AdventureState
}

export type AdventureEvent =
  | { kind: 'mode_opened' }
  | { kind: 'article_read'; ref: string }
  | { kind: 'green_area_visited'; ref: string }
  | { kind: 'route_completed'; meters: number; minutes: number; ref?: string }

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/aventura${path}`, {
      method,
      credentials: 'include',
      signal: AbortSignal.timeout(30_000),
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new AuthError(0, 'Sin conexión con el servidor')
  }
  if (!res.ok) {
    let message = `${method} /aventura${path} → ${res.status}`
    try {
      const data = (await res.json()) as { error?: unknown }
      if (typeof data.error === 'string') message = data.error
    } catch {
      /* respuesta sin JSON */
    }
    throw new AuthError(res.status, message)
  }
  return res.json() as Promise<T>
}

export const getAdventureState = () => call<AdventureState>('GET', '/estado')

export const saveAdventureProfile = (data: { country: string; birthDate: string; titleForm: TitleForm; confirm: true }) =>
  call<AdventureState>('PUT', '/perfil', data)

export const updateAdventureProfile = (data: { titleForm?: TitleForm; guideSeen?: boolean }) =>
  call<AdventureState>('PATCH', '/perfil', data)

export const applyReward = (type: RewardType, reward: string | null) =>
  call<AdventureState>('PUT', `/premios/${type}`, { reward })

export const claimMission = (id: string) => call<AdventureState>('POST', `/misiones/${encodeURIComponent(id)}/recoger`)

export const sendAdventureEvent = (event: AdventureEvent) => call<EventResult>('POST', '/eventos', event)

/**
 * Avisa al modo aventura de algo que ha hecho el jugador (leer un artículo, visitar una
 * zona verde…). Solo si juega en modo aventura; si no tiene perfil o no hay conexión, no
 * pasa nada: el resto de la app no depende de esto.
 */
export function reportAdventureEvent(mode: string | null, event: AdventureEvent): void {
  if (mode !== 'aventura') return
  sendAdventureEvent(event).catch(() => {})
}

// --- NM-29 · Caza de especies -------------------------------------------------------

export interface Energy {
  left: number
  max: number
}

export interface CatalogEntry {
  speciesId: number
  scientificName: string
  locations: number
  captured: boolean
  capturedAt: string | null
}

export interface AdventureCatalog {
  species: CatalogEntry[]
  /** Especies fotografiadas que no cuentan como cazadas en las 120. */
  photographed?: { speciesId: number | null; scientificName: string }[]
  captured: number
  total: number
  energy: Energy
}

export type CaptureStatus = 'registrada' | 'ya-registrada' | 'fuera-del-catalogo' | 'sin-energia' | 'sin-semillas' | 'no-coincide'

export interface CaptureResult {
  /** Rutas de descubrimiento que esta captura acaba de completar (cada una da un sobre). */
  completedRoutes?: string[]
  /** Semillas de la bolsita regalada por encontrar una planta de una ruta (0 o ausente si no hubo). */
  seedsGifted?: number
  status: CaptureStatus
  /** null si la planta identificada no está en el inventario de Valencia. */
  speciesId: number | null
  xp: number
  newAchievements: string[]
  energy: Energy
  state: AdventureState
}

export interface NearbyTarget {
  speciesId: number
  scientificName: string
  locationId: number
  latitude: number
  longitude: number
  distanceMeters: number
}

export const getAdventureCatalog = () => call<AdventureCatalog>('GET', '/catalogo')

/** Apunta una planta identificada: por id de especie o por el nombre científico de Pl@ntNet. */
export const captureSpecies = (species: { speciesId: number } | { scientificName: string }) =>
  call<CaptureResult>('POST', '/capturas', species)

export const getNearbyTarget = (latitude: number, longitude: number) =>
  call<{ target: NearbyTarget | null }>('GET', `/cerca?lat=${latitude.toFixed(5)}&lon=${longitude.toFixed(5)}`)

export interface PackOpened {
  seeds: number
  bonus: boolean
  state: AdventureState
}

/** Abre un sobre de semillas y suma sus semillas. */
export const openSeedPack = () => call<PackOpened>('POST', '/sobres/abrir')

/**
 * Caza con semillas: `targetSpeciesId` es la especie de la zona brillante y la foto, ya identificada
 * por Pl@ntNet, se manda por nombre científico. Solo si coincide se gastan las semillas.
 */
export const seedHunt = (targetSpeciesId: number, found: { speciesId: number } | { scientificName: string }) =>
  call<CaptureResult>('POST', '/caza', { targetSpeciesId, ...found })

export interface DiscoveryStop {
  speciesId: number
  scientificName: string
  captured: boolean
  locationId: number | null
  latitude: number | null
  longitude: number | null
}

export interface DiscoveryRoute {
  id: string
  start: { latitude: number; longitude: number }
  stops: DiscoveryStop[]
  captured: number
  total: number
  completed: boolean
}

/** Las 5 rutas de descubrimiento (5 plantas del inventario de Valencia cada una) con tu progreso. */
export const getDiscoveryRoutes = () => call<{ routes: DiscoveryRoute[] }>('GET', '/rutas')

/** Acciones del panel de pruebas (solo backend local): simular rutas, desbloquear todo o empezar de cero. */
export type AdventureTestAction = 'ruta' | 'ruta-rapida' | 'ruta-madrugada' | 'caza' | 'sobre' | 'todo' | 'reiniciar'

export function runAdventureTest(action: AdventureTestAction): Promise<EventResult> {
  return call<EventResult>('POST', '/pruebas', { action })
}

export type HintLevel = 'direccion' | 'zona' | 'exacta'
/** Semillas que cuesta cada pista (las mismas que cobra el backend). */
export const HINT_COST: Record<HintLevel, number> = { direccion: 1, zona: 2, exacta: 4 }

export interface Hint {
  level: HintLevel
  speciesId: number
  cost: number
  bearing?: number
  distanceMeters?: number
  zone?: { latitude: number; longitude: number; radiusMeters: number }
  exact?: { latitude: number; longitude: number }
}

/** Gasta semillas en una pista sobre una planta sin cazar del catálogo. La dirección necesita dónde estás. */
export const buyHint = (speciesId: number, level: HintLevel, here?: { latitude: number; longitude: number }) =>
  call<{ hint: Hint; state: AdventureState }>('POST', '/pistas', { speciesId, level, ...here })
