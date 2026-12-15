import { Leaf, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { AuthError } from '../../services/auth'
import { HINT_COST, buyHint, getAdventureCatalog } from '../../services/adventure'
import type { AdventureCatalog as Catalog, Hint, HintLevel } from '../../services/adventure'
import type { FichaListItem } from '../../services/ficha'
import { AdventureButton, AdventureDialog, AdventureError, AdventureShell } from './AdventureShell'
import { replaceAdventureState, useAdventureState } from './adventureState'
import { captureKey, readCaptureInfo, readCapturePhotos } from './capturePhotos'
import type { CaptureInfo } from './capturePhotos'
import { displayName, useSpeciesInfo } from './catalogNames'
import { EnergyChip } from './EnergyChip'
import { catalogPhoto } from './virtualRoute'

/**
 * Catálogo de caza (pantalla 3, NM-29): las 120 especies. Las que faltan salen en gris
 * con candado; las cazadas, con su foto y su nombre, y al tocarlas se abre su ficha.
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

export function AdventureCatalog({ onSelectSpecies, onSelectUnlisted }: {
  onSelectSpecies?: (item: FichaListItem) => void
  /** Abre la ficha de una planta fotografiada que no está en el inventario. */
  onSelectUnlisted?: (plant: CaptureInfo & { scientificName: string }, photo: string | null) => void
}) {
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

  // Una sola cuadrícula: primero lo encontrado (cazado o fotografiado) y después lo que falta.
  const mine = readCapturePhotos()
  const identified = readCaptureInfo()
  const photographed = new Set(catalog?.photographed?.map((p) => p.speciesId))
  const listed = new Set(catalog?.species.map((s) => s.speciesId))
  const cells = [
    ...(catalog?.species ?? []).map((s, index) => ({ speciesId: s.speciesId as number | null, scientificName: s.scientificName, number: index + 1, found: s.captured || photographed.has(s.speciesId) })),
    ...(catalog?.photographed ?? []).filter((p) => p.speciesId === null || !listed.has(p.speciesId)).map((p) => ({ ...p, number: 0, found: true })),
  ].sort((a, b) => Number(b.found) - Number(a.found))

  return (
    <AdventureShell title={t('adv.catalog.title')} back="/aventura/juego">
      {error !== null && <AdventureError onRetry={() => setAttempt((n) => n + 1)} />}
      {!catalog && error === null && (
        <>
          <p role="status" className="adv-glass rounded-card p-4 text-center font-bold">{t('common.loading')}</p>
          <ul aria-hidden="true" className="grid grid-cols-3 gap-2">
            {Array.from({ length: 12 }, (_, i) => (
              <li key={i} className="aspect-square animate-pulse rounded-control bg-[#12393A]/10" />
            ))}
          </ul>
        </>
      )}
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
            {cells.map(({ speciesId, scientificName, number, found }) => {
              const item = speciesId === null ? undefined : info.get(speciesId)
              const known = identified[captureKey(speciesId, scientificName)]
              const name = item ? displayName(item, scientificName, lang) : known?.commonNames[0] ?? scientificName
              // Tu foto manda sobre la del catálogo.
              const photo = found ? mine[captureKey(speciesId, scientificName)] ?? catalogPhoto(scientificName, item?.image?.url) : undefined
              return (
                <li
                  key={speciesId ?? scientificName}
                  aria-label={found ? name : `${number} · ${t('adv.catalog.locked')}`}
                  className={`relative flex aspect-square flex-col items-center justify-end overflow-hidden rounded-control p-1.5 text-center ${found ? 'bg-[#E6F6F3]' : 'bg-[#12393A]/5'}`}
                >
                  {found ? (
                    <>
                      {photo
                        ? <img src={photo} alt="" className="absolute inset-0 size-full object-cover" />
                        : <Leaf size={28} aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 opacity-60" />}
                      <span className="relative w-full truncate rounded bg-black/60 px-1 text-caption font-bold text-white">{name}</span>
                      {(item ? onSelectSpecies : onSelectUnlisted) && (
                        <button type="button" aria-label={name} onClick={() => item ? onSelectSpecies?.(item) : onSelectUnlisted?.({ scientificName, commonNames: known?.commonNames ?? [], family: known?.family ?? null }, photo ?? null)} className="absolute inset-0 z-10 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B787C]" />
                      )}
                    </>
                  ) : (
                    <>
                      <button type="button" aria-label={t('adv.hint.locked', { n: number })} onClick={() => setHintFor({ speciesId: speciesId!, number })} className="absolute inset-0 z-10 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C]" />
                      <Lock size={20} aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 opacity-60" />
                      <span aria-hidden="true" className="text-caption opacity-60">{number}</span>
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
