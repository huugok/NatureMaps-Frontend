import { CheckCircle2, Circle, MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { AuthError } from '../../services/auth'
import { getDiscoveryRoutes } from '../../services/adventure'
import type { DiscoveryRoute } from '../../services/adventure'
import { AdventureError, AdventureLoading, AdventureShell } from './AdventureShell'
import { displayName, useSpeciesInfo } from './catalogNames'
import { FROM_ADVENTURE } from './names'

/**
 * Rutas de descubrimiento: cinco paseos por Valencia con cinco plantas del inventario municipal
 * cada uno. Se cazan con la cámara; al completar una ruta se gana un sobre de semillas.
 */
export function AdventureRoutes() {
  const { t, lang } = useApp()
  const [routes, setRoutes] = useState<DiscoveryRoute[] | null>(null)
  const [error, setError] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(0)
  const info = useSpeciesInfo(lang)

  useEffect(() => {
    let cancelled = false
    getDiscoveryRoutes()
      .then((data) => { if (!cancelled) { setRoutes(data.routes); setError(null) } })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof AuthError ? e.status : 500) })
    return () => { cancelled = true }
  }, [attempt])

  if (error === 401) return <Navigate to="/bienvenida" replace />
  if (error === 409) return <Navigate to="/aventura/datos" replace />

  return (
    <AdventureShell title={t('adv.routes.title')} back="/aventura/juego">
      <p className="auth-vignette text-pretty font-bold">{t('adv.routes.intro')}</p>
      {error !== null && <AdventureError onRetry={() => setAttempt((n) => n + 1)} />}
      {error === null && !routes && <AdventureLoading rows={3} />}
      {routes?.map((route) => (
        <section key={route.id} aria-label={t(`adv.route.${route.id}` as Parameters<typeof t>[0])} className="adv-glass flex flex-col gap-3 rounded-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-heading">{t(`adv.route.${route.id}` as Parameters<typeof t>[0])}</h2>
              <p className="text-small opacity-90">{t(`adv.route.${route.id}.desc` as Parameters<typeof t>[0])}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-caption font-bold ${route.completed ? 'bg-[#29A5AA] text-white' : 'bg-[#E6F6F3] text-[#0B4F52]'}`}>
              {route.captured}/{route.total}
            </span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {route.stops.map((stop) => {
              const name = displayName(info.get(stop.speciesId), stop.scientificName, lang)
              return (
                <li key={stop.speciesId} className="flex items-center gap-2">
                  {stop.captured
                    ? <CheckCircle2 size={20} aria-label={t('adv.routes.found')} className="shrink-0 text-[#1F8A5B]" />
                    : <Circle size={20} aria-label={t('adv.routes.missing')} className="shrink-0 opacity-50" />}
                  <span className={`min-w-0 flex-1 truncate ${stop.captured ? 'font-bold' : ''}`}>{name}</span>
                  {!stop.captured && (
                    <Link
                      to={`/mapa?verEspecie=${stop.speciesId}`}
                      state={FROM_ADVENTURE}
                      aria-label={t('adv.routes.seeOnMap', { name })}
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-[#E6F6F3] text-[#0B4F52] active:scale-95"
                    >
                      <MapPin size={18} aria-hidden="true" />
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
          {route.completed
            ? <p className="font-bold text-[#0B4F52]">{t('adv.routes.done')}</p>
            : <Link to="/escanear" state={FROM_ADVENTURE} className="rounded-full bg-[#29A5AA] px-4 py-3 text-center font-bold text-white active:scale-[0.98]">{t('adv.go.cazar')}</Link>}
        </section>
      ))}
    </AdventureShell>
  )
}
