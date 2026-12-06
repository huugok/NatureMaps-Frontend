import { Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { AuthError } from '../../services/auth'
import { HINT_COST, buyHint, getAdventureCatalog } from '../../services/adventure'
import type { AdventureCatalog as Catalog, Hint, HintLevel } from '../../services/adventure'
import { AdventureButton, AdventureDialog, AdventureError, AdventureShell } from './AdventureShell'
import { replaceAdventureState, useAdventureState } from './adventureState'
import { displayName, useSpeciesInfo } from './catalogNames'
import { EnergyChip } from './EnergyChip'
import { catalogPhoto } from './virtualRoute'

/**
 * Catálogo de caza (pantalla 3, NM-29): las 120 especies. Las que faltan salen en gris
 * con candado; las cazadas, con su foto y su nombre.
 */
const DIRECTIONS = ['n', 'ne', 'e', 'se', 's', 'so', 'o', 'no'] as const

function mapLink(point: { latitude: number; longitude: number }) {
  return `https://www.openstreetmap.org/?mlat=${point.latitude}&mlon=${point.longitude}#map=17/${point.latitude}/${point.longitude}`
}

function currentPosition(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null)
  return new Promise((resolve) => navigator.geolocation.getCurrentPosition(
    (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
    () => resolve(null),
    { timeout: 8000, maximumAge: 60_000 },
  ))
}

/** Pistas con semillas sobre una planta sin cazar: dirección, zona aproximada o ubicación exacta. */
function HintDialog({ speciesId, number, seeds, onClose }: { speciesId: number; number: number; seeds: number; onClose: () => void }) {
  const { t } = useApp()
  const [hint, setHint] = useState<Hint | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const buy = async (level: HintLevel) => {
    setBusy(true)
    setMessage(null)
    try {
      const here = level === 'direccion' ? await currentPosition() : undefined
      if (level === 'direccion' && !here) { setMessage(t('adv.hint.noLocation')); return }
      const result = await buyHint(speciesId, level, here ?? undefined)
      replaceAdventureState(result.state)
      setHint(result.hint)
    } catch (e) {
      setMessage(e instanceof AuthError && e.status === 409 ? t('adv.hint.noSeeds') : e instanceof Error ? e.message : t('adv.hunt.error'))
    } finally {
      setBusy(false)
    }
  }

  const point = hint?.exact ?? hint?.zone
  return (
    <AdventureDialog
      title={t('adv.hint.title', { n: number })}
      onClose={onClose}
      actions={<AdventureButton variant="glass" onClick={onClose}>{t('adv.hint.close')}</AdventureButton>}
    >
      <p>{t('adv.hint.desc')}</p>
      {!hint && (['direccion', 'zona', 'exacta'] as const).map((level) => (
        <AdventureButton key={level} disabled={busy || seeds < HINT_COST[level]} onClick={() => void buy(level)}>
          {t(`adv.hint.${level}` as Parameters<typeof t>[0], { cost: HINT_COST[level] })}
        </AdventureButton>
      ))}
      {message && <p role="alert" className="font-bold text-danger">{message}</p>}
      {hint && (
        <div role="status" className="flex flex-col gap-2 font-bold">
          {hint.level === 'direccion' && hint.bearing !== undefined && (
            <p>{t('adv.hint.result.direccion', { direction: t(`adv.dir.${DIRECTIONS[Math.round(hint.bearing / 45) % 8]}` as Parameters<typeof t>[0]), distance: hint.distanceMeters ?? 0 })}</p>
          )}
          {hint.zone && <p>{t('adv.hint.result.zona', { radius: hint.zone.radiusMeters })}</p>}
          {hint.exact && <p>{t('adv.hint.result.exacta')}</p>}
          {point && <a href={mapLink(point)} target="_blank" rel="noreferrer" className="underline">{t('adv.hint.map')}</a>}
        </div>
      )}
    </AdventureDialog>
  )
}

export function AdventureCatalog() {
  const { t, lang } = useApp()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [error, setError] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(0)
  const info = useSpeciesInfo(lang)
  const { state: adventure } = useAdventureState()
  const [hintFor, setHintFor] = useState<{ speciesId: number; number: number } | null>(null)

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
                  {!entry.captured && (
                    <button type="button" aria-label={t('adv.hint.locked', { n: index + 1 })} onClick={() => setHintFor({ speciesId: entry.speciesId, number: index + 1 })} className="absolute inset-0 z-10 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C]" />
                  )}
                  {entry.captured ? (
                    <>
                      {(() => { const photo = catalogPhoto(entry.scientificName, item?.image?.url); return photo && <img src={photo} alt="" className="absolute inset-0 size-full object-cover" /> })()}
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
      {hintFor && <HintDialog speciesId={hintFor.speciesId} number={hintFor.number} seeds={adventure?.seeds?.seeds ?? 0} onClose={() => setHintFor(null)} />}
    </AdventureShell>
  )
}
