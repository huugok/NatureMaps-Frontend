import { useEffect, useState, useSyncExternalStore } from 'react'
import { useApp } from '../../context/useApp'
import { getNearbyTarget } from '../../services/adventure'
import type { NearbyTarget } from '../../services/adventure'
import { simulatedPosition, subscribeSimulatedPosition } from '../../services/simulatedLocation'
import { displayName, useSpeciesInfo } from './catalogNames'
import { directionBetween } from './nudges'
import type { NearbyNudge } from './nudges'

/**
 * Busca una vez la planta del catálogo sin cazar más cercana (a menos de 300 m).
 * `settled` pasa a true cuando ya se sabe (haya planta o no), para no adelantar el pop-up.
 */
export function useNearbyTarget(enabled: boolean) {
  const { lang } = useApp()
  const info = useSpeciesInfo(lang)
  const [found, setFound] = useState<{ target: NearbyTarget; from: { lat: number; lon: number } } | null>(null)
  const [settled, setSettled] = useState(false)

  // En las pruebas (posición simulada) se vuelve a buscar cada vez que «caminas».
  const simulated = useSyncExternalStore(subscribeSimulatedPosition, simulatedPosition)
  const supported = typeof navigator !== 'undefined' && Boolean(navigator.geolocation)

  useEffect(() => {
    if (!enabled) return
    if (!supported) return
    let cancelled = false
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const from = { lat: pos.coords.latitude, lon: pos.coords.longitude }
        getNearbyTarget(from.lat, from.lon)
          .then((res) => { if (!cancelled && res.target) setFound({ target: res.target, from }) })
          .catch(() => {})
          .finally(() => { if (!cancelled) setSettled(true) })
      },
      () => { if (!cancelled) setSettled(true) },
      { timeout: 8000, maximumAge: 60_000 },
    )
    return () => { cancelled = true }
  }, [enabled, supported, simulated])

  const nudge: NearbyNudge | null = found
    ? {
        speciesId: found.target.speciesId,
        name: displayName(info.get(found.target.speciesId), found.target.scientificName, lang),
        distance: found.target.distanceMeters,
        direction: directionBetween(found.from, { lat: found.target.latitude, lon: found.target.longitude }),
      }
    : null
  return { nearby: nudge, settled: settled || !enabled || !supported }
}
