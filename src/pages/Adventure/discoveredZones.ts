// Parques que la persona ha «coloreado» cazando plantas en ellos (modo aventura). Se guardan
// en este dispositivo, por usuaria, igual que las fotos de captura: no se suben al servidor.

import { readStoredUser } from '../../services/auth'
import { fetchGreenAreaAt } from '../../services/greenAreas'

const KEY = 'naturemaps:discovered-zones:'

const listeners = new Set<() => void>()

/** Avisa cuando se descubre un parque nuevo (para repintar el mapa). */
export function subscribeDiscoveredZones(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Identificadores (`groupSlug`) de los parques descubiertos por la usuaria de la sesión. */
export function readDiscoveredZones(): string[] {
  try {
    const user = readStoredUser()
    if (!user) return []
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY + user.id) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((slug): slug is string => typeof slug === 'string') : []
  } catch {
    return []
  }
}

/** Apunta un parque como descubierto. Devuelve true si era nuevo. */
export function addDiscoveredZone(groupSlug: string): boolean {
  try {
    const user = readStoredUser()
    if (!user) return false
    const current = readDiscoveredZones()
    if (current.includes(groupSlug)) return false
    localStorage.setItem(KEY + user.id, JSON.stringify([...current, groupSlug]))
    listeners.forEach((listener) => listener())
    return true
  } catch {
    return false
  }
}

/**
 * Apunta el parque en el que cae un punto. Solo cuenta estar dentro del contorno: un parque
 * «cercano» no se colorea. Un fallo de red o un punto sin parque se ignora, nunca estorba a la captura.
 */
export async function recordZoneAt(latitude: number, longitude: number): Promise<boolean> {
  try {
    const found = await fetchGreenAreaAt(latitude, longitude)
    if (found.relation !== 'inside' || !found.area) return false
    return addDiscoveredZone(found.area.groupSlug)
  } catch {
    return false
  }
}

/** Posición actual, una sola vez y sin pedir permisos nuevos si no se han dado. */
export function recordZoneHere(): void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return
  navigator.geolocation.getCurrentPosition(
    (pos) => { void recordZoneAt(pos.coords.latitude, pos.coords.longitude) },
    () => {},
    { maximumAge: 60000, timeout: 8000 },
  )
}
