import { Search as SearchIcon, SlidersHorizontal, Sprout } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Page } from '../../components/Page'
import { Input } from '../../components/ui/Input'
import { useApp } from '../../context/useApp'
import { repairTextEncoding } from '../../i18n/format'
import { commonNameFor, getAllSpeciesList, getFloweringSpeciesInRange } from '../../services/ficha'
import type { FichaListItem } from '../../services/ficha'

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
  const currentMonth = new Date().getMonth() + 1

  return (
    <Page title={t('search.title')} back onBack={() => navigate('/inicio')} backClassName="border border-surface/80 bg-muted/20 text-catalog-dark shadow-raised hover:bg-muted/30" settings={false}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-label={t('search.floweringFilter')}
          onClick={() => {
            setFiltersOpen((open) => !open)
            setFloweringRange((range) => range ?? { start: currentMonth, end: currentMonth % 12 + 1 })
          }}
          className={`flex size-12 shrink-0 items-center justify-center rounded-card border shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${floweringRange ? 'border-catalog-teal bg-catalog-soft text-catalog-dark' : 'border-catalog-line bg-surface text-catalog-dark'}`}
        >
          <SlidersHorizontal size={20} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1"><Input icon={SearchIcon} type="search" value={query} placeholder={t('search.placeholder')} onChange={(event) => setQuery(event.target.value)} /></div>
      </div>

      {filtersOpen && floweringRange && (
        <section className="rounded-card border border-catalog-line bg-surface p-4 shadow-raised" aria-label={t('search.floweringFilter')}>
          <div className="flex justify-between text-small font-semibold text-ink">
            <span>{t('search.floweringFilter')}</span>
            <span className="capitalize text-catalog-dark">{monthName(floweringRange.start)} – {monthName(floweringRange.end)}</span>
          </div>
          <div className="month-range relative mx-2 mt-3 h-8" style={{ '--range-start': `${((floweringRange.start - 1) / 11) * 100}%`, '--range-end': `${((floweringRange.end - 1) / 11) * 100}%` } as React.CSSProperties}>
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" />
            <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-catalog-teal" style={{ left: 'var(--range-start)', width: 'calc(var(--range-end) - var(--range-start))' }} />
            <input type="range" min="1" max="12" value={floweringRange.start} aria-label={t('search.fromMonth')} aria-valuetext={monthName(floweringRange.start)} onChange={(event) => setFloweringRange((range) => ({ start: Number(event.target.value), end: range?.end ?? Number(event.target.value) }))} />
            <input type="range" min="1" max="12" value={floweringRange.end} aria-label={t('search.toMonth')} aria-valuetext={monthName(floweringRange.end)} onChange={(event) => setFloweringRange((range) => ({ start: range?.start ?? Number(event.target.value), end: Number(event.target.value) }))} />
          </div>
          <button type="button" onClick={() => { setFloweringRange(null); setFiltersOpen(false) }} className="mt-2 min-h-11 text-small font-medium text-catalog-dark underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal">{t('search.clearFloweringFilter')}</button>
        </section>
      )}

      {catalog === null && <p role="status" className="py-4 text-small text-muted">{t('search.loading')}</p>}
      {failed && <p role="alert" className="py-4 text-small text-danger">{t('search.catalogError')}</p>}
      {catalog !== null && !failed && visible.length === 0 && <p role="status" className="py-8 text-center text-small text-muted">{t('search.noResults')}</p>}
      {catalog !== null && !failed && visible.length > 0 && (
        <>
          <p className="self-end text-caption text-muted tabular-nums">{visible.length}/{catalog.length}</p>
          <ul className="grid grid-cols-2 gap-3">
            {visible.map((species) => {
              const commonName = repairTextEncoding(commonNameFor(species.names, lang) ?? species.scientificName)
              return <SpeciesCard key={species.id} species={species} commonName={commonName} onSelect={onSelectSpecies} />
            })}
          </ul>
          <div aria-hidden="true" className="h-48 shrink-0" />
        </>
      )}
    </Page>
  )
}

function SpeciesCard({ species, commonName, onSelect }: {
  species: FichaListItem
  commonName: string
  onSelect?: (species: FichaListItem) => void
}) {
  const [imageFailed, setImageFailed] = useState(false)
  return (
    <li>
      <button type="button" onClick={() => onSelect?.(species)} className="flex h-full w-full flex-col overflow-hidden rounded-[20px] border border-catalog-line bg-surface text-left shadow-raised transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal">
        <span className="relative block aspect-square w-full bg-catalog-soft">
          {species.image?.url && !imageFailed ? <img src={species.image.url} alt="" loading="lazy" onError={() => setImageFailed(true)} className="absolute inset-0 h-full w-full object-cover outline outline-1 -outline-offset-1 outline-black/10" /> : <span className="grid h-full place-items-center text-catalog-teal"><Sprout size={40} aria-hidden="true" /></span>}
        </span>
        <span className="flex min-h-[64px] w-full flex-col p-2.5">
          <span className="line-clamp-2 text-small font-bold leading-tight text-ink">{commonName}</span>
          <span className="mt-1 line-clamp-1 text-caption italic text-muted">{repairTextEncoding(species.scientificName)}</span>
        </span>
      </button>
    </li>
  )
}
