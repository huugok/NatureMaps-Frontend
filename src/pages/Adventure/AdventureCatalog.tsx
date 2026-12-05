import { Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { AuthError } from '../../services/auth'
import { getAdventureCatalog } from '../../services/adventure'
import type { AdventureCatalog as Catalog } from '../../services/adventure'
import { AdventureError, AdventureShell } from './AdventureShell'
import { displayName, useSpeciesInfo } from './catalogNames'
import { EnergyChip } from './EnergyChip'

/**
 * Catálogo de caza (pantalla 3, NM-29): las 120 especies. Las que faltan salen en gris
 * con candado; las cazadas, con su foto y su nombre.
 */
export function AdventureCatalog() {
  const { t, lang } = useApp()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [error, setError] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(0)
  const info = useSpeciesInfo(lang)

  useEffect(() => {
    let cancelled = false
    getAdventureCatalog()
      .then((data) => { if (!cancelled) { setCatalog(data); setError(null) } })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof AuthError ? e.status : 500) })
    return () => { cancelled = true }
  }, [attempt])

  if (error === 401) return <Navigate to="/bienvenida" replace />
  if (error === 409) return <Navigate to="/aventura/datos" replace />

  return (
    <AdventureShell title={t('adv.catalog.title')} back="/aventura/juego">
      {error !== null && <AdventureError onRetry={() => setAttempt((n) => n + 1)} />}
      {catalog && (
        <>
          <div className="adv-glass flex items-center justify-between gap-3 rounded-card p-4">
            <div className="min-w-0 flex-1">
              <p className="font-display text-heading">{t('adv.catalog.count', { captured: catalog.captured, total: catalog.total })}</p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#C1E1DD]">
                <div className="h-full rounded-full bg-[#29A5AA]" style={{ width: `${catalog.total ? (catalog.captured / catalog.total) * 100 : 0}%` }} />
              </div>
            </div>
            <EnergyChip energy={catalog.energy} />
          </div>
          {catalog.captured === 0 && <p className="auth-vignette font-bold text-pretty">{t('adv.catalog.empty')}</p>}
          <ul className="grid grid-cols-3 gap-2">
            {catalog.species.map((entry, index) => {
              const item = info.get(entry.speciesId)
              const name = displayName(item, entry.scientificName, lang)
              return (
                <li
                  key={entry.speciesId}
                  aria-label={entry.captured ? name : `${index + 1} · ${t('adv.catalog.locked')}`}
                  className={`relative flex aspect-square flex-col items-center justify-end overflow-hidden rounded-control p-1.5 text-center ${entry.captured ? 'bg-[#E6F6F3]' : 'bg-[#12393A]/5'}`}
                >
                  {entry.captured ? (
                    <>
                      {item?.image?.url && <img src={item.image.url} alt="" className="absolute inset-0 size-full object-cover" />}
                      <span className="relative w-full truncate rounded bg-black/45 px-1 text-caption font-bold">{name}</span>
                    </>
                  ) : (
                    <>
                      <Lock size={20} aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 opacity-60" />
                      <span aria-hidden="true" className="text-caption opacity-60">{index + 1}</span>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </AdventureShell>
  )
}
