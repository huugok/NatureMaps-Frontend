import { useEffect, useState } from 'react'
import { useApp } from '../../context/useApp'
import { getNearbyTarget } from '../../services/adventure'
import type { NearbyTarget } from '../../services/adventure'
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
  }, [enabled, supported])

  const nudge: NearbyNudge | null = found
    ? {
        speciesId: found.target.speciesId,
        name: displayName(info.get(found.target.speciesId), found.target.scientificName, lang),
        distance: found.target.distanceMeters,
        latitude: found.target.latitude,
        longitude: found.target.longitude,
        direction: directionBetween(found.from, { lat: found.target.latitude, lon: found.target.longitude }),
      }
    : null
  return { nearby: nudge, settled: settled || !enabled || !supported }
}
