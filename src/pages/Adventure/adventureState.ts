import { useCallback, useEffect, useState } from 'react'
import { AuthError } from '../../services/auth'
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

/** Estado del modo aventura del backend, con recarga y reemplazo tras cada acción. */
export function useAdventureState() {
  const [state, setState] = useState<AdventureState | null>(null)
  const [error, setError] = useState<number | null>(null)

  const load = useCallback(() => getAdventureState()
    .then((data) => { setState(data); setError(null) })
    .catch((e: unknown) => setError(e instanceof AuthError ? e.status : 500)), [])

  useEffect(() => { void load() }, [load])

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
