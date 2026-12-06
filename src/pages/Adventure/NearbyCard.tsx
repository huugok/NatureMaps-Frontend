import { MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { NearbyNudge } from './nudges'

/** «Hay una planta del catálogo cerca» como tarjeta fija en la pantalla del modo. */
export function NearbyCard({ nearby }: { nearby: NearbyNudge | null }) {
  const { t } = useApp()
  if (!nearby) return null
  return (
    <section role="status" className="flex items-center gap-3 rounded-card bg-white p-4 text-ink shadow-raised">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><MapPin size={22} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t('adv.near.title')}</p>
        <p className="text-small text-muted">{t('adv.near.desc', { name: nearby.name, distance: nearby.distance })} · {t(`adv.dir.${nearby.direction}` as Parameters<typeof t>[0])}</p>
      </div>
      <Link to="/escanear" className="shrink-0 rounded-full bg-accent px-4 py-2.5 text-small font-bold text-on-accent">{t('adv.near.go')}</Link>
    </section>
  )
}
