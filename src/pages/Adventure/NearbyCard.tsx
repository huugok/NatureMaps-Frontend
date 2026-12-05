import { MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { getNearbyTarget } from '../../services/adventure'
import type { NearbyTarget } from '../../services/adventure'
import { displayName, useSpeciesInfo } from './catalogNames'

/**
 * «Hay una planta del catálogo cerca» (pop-up del diseño): pide la ubicación una vez y,
 * si hay un ejemplar sin cazar a menos de 300 m, invita a ir a por él.
 */
export function NearbyCard() {
  const { t, lang } = useApp()
  const [target, setTarget] = useState<NearbyTarget | null>(null)
  const info = useSpeciesInfo(lang)

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return
    let cancelled = false
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        getNearbyTarget(pos.coords.latitude, pos.coords.longitude)
          .then((res) => { if (!cancelled) setTarget(res.target) })
          .catch(() => {})
      },
      () => {},
      { timeout: 8000, maximumAge: 60_000 },
    )
    return () => { cancelled = true }
  }, [])

  if (!target) return null
  const name = displayName(info.get(target.speciesId), target.scientificName, lang)
  return (
    <section role="status" className="flex items-center gap-3 rounded-card bg-white p-4 text-ink shadow-raised">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><MapPin size={22} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t('adv.near.title')}</p>
        <p className="text-small text-muted">{t('adv.near.desc', { name, distance: target.distanceMeters })}</p>
      </div>
      <Link to="/escanear" className="shrink-0 rounded-full bg-accent px-4 py-2.5 text-small font-bold text-on-accent">{t('adv.near.go')}</Link>
    </section>
  )
}
