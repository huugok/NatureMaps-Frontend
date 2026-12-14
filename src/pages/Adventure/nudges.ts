// Pop-ups que animan a seguir jugando: al entrar al modo y después de cada acción.
// Se elige el aviso más útil en ese momento y se deja una pausa entre avisos para no agobiar.

import type { AdventureState } from '../../services/adventure'
import { ACTION_LINKS } from './names'

/** Planta del catálogo sin cazar cerca de la jugadora (solo con la caza de especies). */
export interface NearbyNudge {
  speciesId: number
  name: string
  distance: number
  /** Dónde está el ejemplar (para llevar al mapa). */
  latitude?: number
  longitude?: number
  /** Punto cardinal hacia el ejemplar: 'n', 'ne', 'e', 'se', 's', 'so', 'o', 'no'. */
  direction: Direction
}

export type Direction = 'n' | 'ne' | 'e' | 'se' | 's' | 'so' | 'o' | 'no'

export type Nudge =
  | { kind: 'nearby'; id: string; nearby: NearbyNudge; to: string }
  | { kind: 'claim'; id: string; mission: string; xp: number; to: string }
  | { kind: 'almost'; id: string; achievement: string; left: number; to: string }
  | { kind: 'mission'; id: string; mission: string; period: 'diaria' | 'semanal' | 'aventurero'; progress: number; goal: number; to: string }
  | { kind: 'explore'; id: string; to: string }

export const NUDGE_PAUSE_MS = 3 * 60_000
const KEY = 'naturemaps:adv-nudge'

interface Seen { at: number; id: string | null }

function readSeen(): Seen {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Seen | null
    return raw && typeof raw.at === 'number' ? raw : { at: 0, id: null }
  } catch {
    return { at: 0, id: null }
  }
}

export function canNudge(now = Date.now()): boolean {
  return now - readSeen().at >= NUDGE_PAUSE_MS
}

export function markNudged(id: string, now = Date.now()) {
  try { localStorage.setItem(KEY, JSON.stringify({ at: now, id })) } catch { /* sin almacenamiento: se vuelve a avisar */ }
}

/** Todos los avisos posibles, del más al menos importante. */
export function nudgeCandidates(state: AdventureState, nearby: NearbyNudge | null = null): Nudge[] {
  const list: Nudge[] = []
  if (nearby) list.push({ kind: 'nearby', id: `cerca-${nearby.speciesId}`, nearby, to: '/escanear' })
  for (const m of state.missions) {
    if (m.completed && !m.claimed) list.push({ kind: 'claim', id: `recoger-${m.id}`, mission: m.id, xp: m.xp, to: '/aventura/misiones' })
  }
  const close = state.achievements
    .filter((a) => !a.unlocked && !a.pending && a.progress > 0 && a.progress / a.goal >= 0.6)
    .sort((a, b) => b.progress / b.goal - a.progress / a.goal)
  for (const a of close) {
    list.push({ kind: 'almost', id: `casi-${a.id}`, achievement: a.id, left: a.goal - a.progress, to: ACTION_LINKS[a.id]?.to ?? '/aventura/logros' })
  }
  for (const period of ['diaria', 'semanal', 'aventurero'] as const) {
    for (const m of state.missions) {
      if (m.period !== period || m.completed || m.pending) continue
      list.push({ kind: 'mission', id: `mision-${m.id}`, mission: m.id, period, progress: m.progress, goal: m.goal, to: ACTION_LINKS[m.id]?.to ?? '/aventura/misiones' })
    }
  }
  list.push({ kind: 'explore', id: 'descubre', to: '/descubre' })
  return list
}

/** El aviso a mostrar: el más importante que no sea el mismo que la última vez. */
export function pickNudge(state: AdventureState, nearby: NearbyNudge | null = null): Nudge {
  const list = nudgeCandidates(state, nearby)
  const last = readSeen().id
  return list.find((n) => n.id !== last) ?? list[0]
}

/** Rumbo (grados desde el norte) de un punto a otro, en uno de los 8 puntos cardinales. */
export function directionBetween(from: { lat: number; lon: number }, to: { lat: number; lon: number }): Direction {
  const rad = Math.PI / 180
  const dLon = (to.lon - from.lon) * rad
  const y = Math.sin(dLon) * Math.cos(to.lat * rad)
  const x = Math.cos(from.lat * rad) * Math.sin(to.lat * rad) - Math.sin(from.lat * rad) * Math.cos(to.lat * rad) * Math.cos(dLon)
  const bearing = (Math.atan2(y, x) / rad + 360) % 360
  const names: Direction[] = ['n', 'ne', 'e', 'se', 's', 'so', 'o', 'no']
  return names[Math.round(bearing / 45) % 8]
}
