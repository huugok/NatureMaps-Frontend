import { useCallback, useEffect, useState } from 'react'
import { AuthError, SESSION_STORAGE_KEY } from '../../services/auth'
import { getAdventureState } from '../../services/adventure'
import type { AdventureState } from '../../services/adventure'

/** Clave de sessionStorage: la intro con música solo sale una vez por sesión. */
export const INTRO_SEEN_KEY = 'naturemaps:adventure-intro'

export function markIntroSeen() {
  try { sessionStorage.setItem(INTRO_SEEN_KEY, '1') } catch { /* modo privado */ }
}

export function introSeen(): boolean {
  try { return sessionStorage.getItem(INTRO_SEEN_KEY) === '1' } catch { return false }
}

// Último estado recibido, compartido entre pantallas del modo: al pasar de Inicio a Logros,
// Misiones o Premios se pinta al momento y se refresca por detrás. Va ligado a la sesión
// guardada para no enseñar el progreso de otra cuenta tras cambiar de usuario.
let cached: { session: string | null; state: AdventureState } | null = null

function sessionKey(): string | null {
  try { return localStorage.getItem(SESSION_STORAGE_KEY) } catch { return null }
}

function cachedState(): AdventureState | null {
  return cached && cached.session === sessionKey() ? cached.state : null
}

const listeners = new Set<() => void>()

function remember(state: AdventureState | null) {
  cached = state ? { session: sessionKey(), state } : null
  listeners.forEach((listener) => listener())
}

/** Para useSyncExternalStore: avisa cuando cambia el estado compartido (p. ej. al abrir un sobre). */
export function subscribeAdventureState(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Último estado compartido, o null si aún no ha llegado (el contador de semillas lo lee desde cualquier pantalla). */
export function currentAdventureState(): AdventureState | null {
  return cachedState()
}

/** Reemplaza el estado compartido tras una acción que no pasa por una pantalla con el hook (p. ej. comprar una pista). */
export function replaceAdventureState(state: AdventureState) {
  remember(state)
}

/** Solo para los tests: olvida el estado compartido entre pantallas. */
export function clearAdventureStateCache() {
  cached = null
}

/** Estado del modo aventura del backend, con recarga y reemplazo tras cada acción. */
export function useAdventureState() {
  const [state, setLocal] = useState<AdventureState | null>(cachedState)
  const [error, setError] = useState<number | null>(null)

  const setState = useCallback((next: AdventureState | null) => {
    remember(next)
    setLocal(next)
  }, [])

  const load = useCallback(() => getAdventureState()
    .then((data) => { setState(data); setError(null) })
    .catch((e: unknown) => {
      const status = e instanceof AuthError ? e.status : 500
      if (status === 401) remember(null)
      setError(status)
    }), [setState])

  useEffect(() => { void load() }, [load])
  // Si otra pantalla (o el contador de semillas) cambia el estado compartido, esta se pone al día.
  useEffect(() => subscribeAdventureState(() => setLocal(cachedState())), [])

  const reload = useCallback(() => { setError(null); void load() }, [load])

  return { state, setState, error, reload }
}

export type Celebration =
  | { kind: 'achievement'; id: string }
  | { kind: 'level'; level: number }
  | { kind: 'reward'; id: string }

/** Lo que se ha ganado entre dos estados: logros nuevos, subida de nivel y premios desbloqueados. */
export function celebrationsBetween(before: AdventureState | null, after: AdventureState): Celebration[] {
  if (!before) return []
  const had = new Set(before.achievements.filter((a) => a.unlocked).map((a) => a.id))
  const hadRewards = new Set(before.rewards.filter((r) => r.unlocked).map((r) => r.id))
  const list: Celebration[] = after.level > before.level ? [{ kind: 'level', level: after.level }] : []
  for (const a of after.achievements) if (a.unlocked && !had.has(a.id)) list.push({ kind: 'achievement', id: a.id })
  for (const r of after.rewards) if (r.unlocked && !hadRewards.has(r.id)) list.push({ kind: 'reward', id: r.id })
  return list
}
