import { ArrowLeft, Search as SearchIcon, SlidersHorizontal, Sprout, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IconButton } from '../../components/ui/IconButton'
import { Input } from '../../components/ui/Input'
import { NatureMapsMark } from '../../components/ui/NatureMapsMark'
import { useApp } from '../../context/useApp'
import { repairTextEncoding } from '../../i18n/format'
import { commonNameFor, getAllSpeciesList, getFloweringSpeciesInRange } from '../../services/ficha'
import type { FichaListItem } from '../../services/ficha'
import { getSpeciesPhoto } from '../../services/speciesPhoto'

interface SearchProps { onSelectSpecies?: (species: FichaListItem) => void }
type MonthRange = { start: number; end: number } | null

function normalize(value: string) {
  return repairTextEncoding(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim()
}

/** Catálogo de especies con búsqueda y el filtro de floración ya disponible. */
export function Search({ onSelectSpecies }: SearchProps) {
  const { t, lang } = useApp()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [floweringRange, setFloweringRange] = useState<MonthRange>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [catalog, setCatalog] = useState<FichaListItem[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setCatalog(null)
    setFailed(false)
    const request = floweringRange
      ? getFloweringSpeciesInRange(floweringRange.start, floweringRange.end, lang)
      : getAllSpeciesList(lang)
    request.then((items) => { if (!cancelled) setCatalog(items) })
      .catch(() => { if (!cancelled) { setCatalog([]); setFailed(true) } })
    return () => { cancelled = true }
  }, [lang, floweringRange])

  const monthName = (month: number) => new Intl.DateTimeFormat(lang === 'va' ? 'ca' : lang, { month: 'long' })
    .format(new Date(2020, month - 1, 1))
  const visible = useMemo(() => {
    const needle = normalize(query)
    return (catalog ?? []).filter((species) => !needle || normalize([
      species.scientificName,
      ...species.names.map((name) => name.name),
    ].join(' ')).includes(needle))
  }, [catalog, query])

  return (
    <div className="liquid-glass-page flex min-h-full flex-col pt-[env(safe-area-inset-top)]">
      <div className="sticky top-0 z-20 flex flex-col gap-3 border-b border-catalog-line/45 bg-surface/82 px-4 pt-[calc(20px+var(--app-top-inset))] pb-3.5 shadow-[0_6px_20px_-8px_rgb(72_145_156/0.18)] backdrop-blur-xl">
        <header className="flex items-center gap-3">
          <IconButton
            icon={ArrowLeft}
            label={t('common.back')}
            onClick={() => navigate('/inicio')}
          />
          <h1 className="min-w-0 flex-1 font-display text-title text-balance break-words">{t('search.title')}</h1>
        </header>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-label={t('search.floweringFilter')}
            onClick={() => {
              setFiltersOpen((open) => !open)
              setFloweringRange((range) => range ?? { start: 1, end: 12 })
            }}
            className={`flex size-12 shrink-0 items-center justify-center rounded-full shadow-catalog-card transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${floweringRange ? 'bg-catalog-soft text-catalog-dark ring-1 ring-catalog-teal/40' : 'bg-surface text-catalog-dark ring-1 ring-black/[0.04] hover:bg-surface-2'}`}
          >
            <SlidersHorizontal size={20} aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1"><Input icon={SearchIcon} type="search" value={query} placeholder={t('search.placeholder')} onChange={(event) => setQuery(event.target.value)} /></div>
        </div>

        {filtersOpen && floweringRange && (
          <section className="rounded-[22px] bg-surface p-4 shadow-catalog-card ring-1 ring-black/[0.04]" aria-label={t('search.floweringFilter')}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-small font-bold text-ink">{t('search.floweringFilter')}</span>
              <span className="rounded-full bg-catalog-soft px-3 py-1 text-caption font-semibold capitalize text-catalog-dark">
                {monthName(floweringRange.start)} – {monthName(floweringRange.end)}
              </span>
            </div>
            <div className="month-range relative mx-2 mt-3.5 h-8" style={{ '--range-start': `${((floweringRange.start - 1) / 11) * 100}%`, '--range-end': `${((floweringRange.end - 1) / 11) * 100}%` } as React.CSSProperties}>
              <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-catalog-soft" />
              <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-catalog-teal" style={{ left: 'var(--range-start)', width: 'calc(var(--range-end) - var(--range-start))' }} />
              <input type="range" min="1" max="12" value={floweringRange.start} aria-label={t('search.fromMonth')} aria-valuetext={monthName(floweringRange.start)} onChange={(event) => setFloweringRange((range) => ({ start: Number(event.target.value), end: range?.end ?? Number(event.target.value) }))} />
              <input type="range" min="1" max="12" value={floweringRange.end} aria-label={t('search.toMonth')} aria-valuetext={monthName(floweringRange.end)} onChange={(event) => setFloweringRange((range) => ({ start: range?.start ?? Number(event.target.value), end: Number(event.target.value) }))} />
            </div>
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => { setFloweringRange(null); setFiltersOpen(false) }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-catalog-soft/80 px-4 text-small font-semibold text-catalog-dark transition-colors hover:bg-catalog-soft active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
              >
                <X size={15} aria-hidden="true" />
                {t('search.clearFloweringFilter')}
              </button>
            </div>
          </section>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 px-4 pt-3 pb-6">
        {catalog === null && <p role="status" className="py-4 text-small text-muted">{t('search.loading')}</p>}
        {failed && <p role="alert" className="py-4 text-small text-danger">{t('search.catalogError')}</p>}
        {catalog !== null && !failed && visible.length === 0 && <p role="status" className="py-8 text-center text-small text-muted">{t('search.noResults')}</p>}
        {catalog !== null && !failed && visible.length > 0 && (
          <>
            <p className="self-end text-caption text-muted tabular-nums">{visible.length}/{catalog.length}</p>
            <ul className="grid grid-cols-2 gap-3.5">
              {visible.map((species) => {
                const commonName = repairTextEncoding(commonNameFor(species.names, lang) ?? species.scientificName)
                return <SpeciesCard key={species.id} species={species} commonName={commonName} onSelect={onSelectSpecies} />
              })}
            </ul>
            <CatalogEndMark />
          </>
        )}
      </div>
    </div>
  )
}

function SpeciesCard({ species, commonName, onSelect }: {
  species: FichaListItem
  commonName: string
  onSelect?: (species: FichaListItem) => void
}) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null)
  const personalPhoto = getSpeciesPhoto(species)
  const imageUrl = personalPhoto ?? species.image?.url

  return (
    <li>
      <button type="button" onClick={() => onSelect?.(species)} className="flex h-full w-full flex-col overflow-hidden rounded-[22px] bg-surface text-left shadow-catalog-card ring-1 ring-black/[0.03] transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal">
        <span className="relative block aspect-[1.55/1] w-full overflow-hidden bg-catalog-soft/60">
          {imageUrl && failedImageUrl !== imageUrl ? <img src={imageUrl} alt="" loading="lazy" onError={() => setFailedImageUrl(imageUrl)} className="absolute inset-0 h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-catalog-teal"><Sprout size={36} aria-hidden="true" /></span>}
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-[linear-gradient(180deg,transparent_0%,color-mix(in_oklch,var(--color-surface)_45%,transparent)_45%,color-mix(in_oklch,var(--color-surface)_88%,transparent)_78%,var(--color-surface)_100%)]" />
        </span>
        <span className="flex w-full flex-1 flex-col justify-start gap-1 px-3.5 pt-1 pb-3.5">
          <span className="line-clamp-2 text-small font-bold leading-snug text-ink">{commonName}</span>
          <span className="line-clamp-1 text-caption italic text-muted">{repairTextEncoding(species.scientificName)}</span>
        </span>
      </button>
    </li>
  )
}

function CatalogEndMark() {
  return (
    <div aria-hidden="true" className="flex justify-center pt-5 pb-2">
      <NatureMapsMark size={38} className="text-catalog-line" />
    </div>
  )
}
