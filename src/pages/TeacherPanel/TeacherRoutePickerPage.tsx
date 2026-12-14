import { BookOpen, Check, ChevronDown, ChevronUp, ClipboardList, Flag, Leaf, MapPin, Plus, Search as SearchIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { formatDistance, formatDuration } from '../../i18n/format'
import {
  fetchTeacherSession,
  readSelectedClassCode,
  updateTeacherSession,
  type ClassSessionSummary,
  type PedagogicalStop,
} from '../../services/education'
import { fetchRouteDetail, fetchRouteList, type RouteDetail, type RouteSummary, type RouteTheme } from '../../services/routes'
import { EduButton, TeacherHeader } from './TeacherChrome'

type ThemeFilter = 'all' | RouteTheme

const THEME_FILTERS: readonly ThemeFilter[] = ['all', 'botanica', 'cultural', 'mixta']

/**
 * Selector y configuración de Ruta Educativa (PA 4255 + Mockup 1.6.D.1).
 * Estética turquesa + liquid glass sin botones verdes antiguos.
 */
export function TeacherRoutePickerPage() {
  const { lang, t } = useApp()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const classCode = searchParams.get('clase') ?? readSelectedClassCode() ?? ''

  const [session, setSession] = useState<ClassSessionSummary | null>(null)
  const [catalog, setCatalog] = useState<RouteSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [query, setQuery] = useState('')
  const [themeFilter, setThemeFilter] = useState<ThemeFilter>('all')
  const [selectedRouteId, setSelectedRouteId] = useState<number | null>(null)
  const [expandedRouteId, setExpandedRouteId] = useState<number | null>(null)
  const [routeDetails, setRouteDetails] = useState<Record<number, RouteDetail>>({})
  const [notes, setNotes] = useState('')
  const [disabledStops, setDisabledStops] = useState<Record<number, boolean>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    if (!classCode) {
      navigate('/profesor', { replace: true })
      return
    }
    const controller = new AbortController()
    Promise.all([
      fetchTeacherSession(classCode, controller.signal),
      fetchRouteList(controller.signal),
    ])
      .then(([sessionData, routes]) => {
        if (controller.signal.aborted) return
        setSession(sessionData)
        setCatalog(routes)
        setNotes(sessionData.pedagogicalNotes ?? '')
        if (sessionData.activeRoute) {
          setSelectedRouteId(sessionData.activeRoute.id)
          setExpandedRouteId(sessionData.activeRoute.id)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(t('teacher.routePicker.error'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [classCode, navigate, t])

  useEffect(() => {
    const targetId = expandedRouteId ?? selectedRouteId
    if (targetId === null || routeDetails[targetId]) return
    const controller = new AbortController()
    fetchRouteDetail(targetId, controller.signal)
      .then((detail) => {
        if (!controller.signal.aborted) {
          setRouteDetails((current) => ({ ...current, [targetId]: detail }))
        }
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [expandedRouteId, selectedRouteId, routeDetails])

  const filteredRoutes = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return catalog.filter((route) => {
      if (themeFilter !== 'all' && route.theme !== themeFilter) return false
      if (!needle) return true
      return (
        route.name.toLowerCase().includes(needle)
        || route.description.toLowerCase().includes(needle)
      )
    })
  }, [catalog, query, themeFilter])

  const selectedDetail = selectedRouteId !== null ? routeDetails[selectedRouteId] ?? null : null
  const selectedRouteSummary = useMemo(
    () => catalog.find((r) => r.id === selectedRouteId) ?? null,
    [catalog, selectedRouteId],
  )

  function handleSelectRoute(routeId: number) {
    setSelectedRouteId(routeId)
    setExpandedRouteId(routeId)
    setDisabledStops({})
    setSaveError(null)
  }

  function toggleStopRequired(stopIndex: number) {
    setDisabledStops((current) => ({ ...current, [stopIndex]: !current[stopIndex] }))
  }

  async function handleConfirm(nextRoute: 'panel' | 'quiz' = 'panel') {
    if (!session || selectedRouteId === null) return
    setSaving(true)
    setSaveError(null)
    try {
      const stopsSource = selectedDetail?.stops
        ?? (session.activeRoute?.id === selectedRouteId ? session.activeRoute.stops : [])
      const pedagogicalStops: PedagogicalStop[] | null = stopsSource.length > 0
        ? stopsSource
            .map((stop, index) => ({
              stopIndex: index,
              name: stop.name,
              speciesId: stop.speciesId,
              required: !disabledStops[index],
            }))
            .filter((s) => s.required)
        : null

      await updateTeacherSession(session.code, {
        activeRouteId: selectedRouteId,
        pedagogicalNotes: notes.trim().length > 0 ? notes.trim() : null,
        pedagogicalStops,
      })
      const target = nextRoute === 'quiz'
        ? `/profesor/test?clase=${encodeURIComponent(session.code)}`
        : `/profesor?clase=${encodeURIComponent(session.code)}`
      navigate(target, { replace: true })
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('auth.error.generic'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="edu-surface flex min-h-full flex-col">
      <TeacherHeader
        title={t('teacher.routePicker.title')}
        subtitle={session ? `${session.name}${user ? ` · ${user.name}` : ''}` : undefined}
        backTo={classCode ? `/profesor?clase=${encodeURIComponent(classCode)}` : '/profesor'}
      />

      <div className="-mt-4 relative z-10 flex flex-1 flex-col gap-4 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        {/* Buscador y filtros por temática */}
        <div className="flex flex-col gap-2.5">
          <div className="relative">
            <SearchIcon
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-hero-ink"
            />
            <input
              type="search"
              aria-label={t('teacher.routePicker.searchPlaceholder')}
              placeholder={t('teacher.routePicker.searchPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="edu-glass-card min-h-12 w-full rounded-full pr-4 pl-11 text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-teal"
            />
          </div>

          <div className="route-carousel flex gap-2 pb-1">
            {THEME_FILTERS.map((theme) => {
              const active = themeFilter === theme
              const label = theme === 'all' ? t('teacher.routePicker.allThemes') : t(`routes.theme.${theme}`)
              return (
                <button
                  key={theme}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setThemeFilter(theme)}
                  className={`route-carousel__item edu-pressable min-h-11 shrink-0 rounded-full px-4 py-2 text-small font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    active ? 'edu-btn-primary' : 'edu-btn-glass'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>

          <EduButton variant="glass" size="sm" block icon={Plus} to="/rutas/nueva">
            {t('teacher.routePicker.createCustom')}
          </EduButton>
        </div>

        {/* Conocimiento de la asignatura */}
        <section className="edu-glass-card flex flex-col gap-2 rounded-panel p-4">
          <label htmlFor="pedagogical-notes" className="inline-flex items-center gap-1.5 text-small font-bold text-ink">
            <BookOpen size={15} aria-hidden="true" className="text-hero-teal" />
            <span>{t('teacher.pedagogicalNotesLabel')}</span>
          </label>
          <input
            id="pedagogical-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('teacher.routePicker.notesPlaceholder')}
            maxLength={300}
            className="min-h-11 rounded-card border border-catalog-line bg-surface px-3.5 py-2 text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-teal"
          />
        </section>

        {loading && (
          <p role="status" className="py-8 text-center text-small text-muted">
            {t('teacher.routePicker.loading')}
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-panel bg-surface p-4 text-small font-semibold text-danger-strong shadow-raised">
            {error}
          </p>
        )}

        {!loading && !error && filteredRoutes.length === 0 && (
          <p className="edu-glass-card rounded-panel p-5 text-center text-small text-muted">
            {t('teacher.routePicker.noMatches')}
          </p>
        )}

        {/* Listado de rutas disponibles con detalle de paradas (inicio y fin) */}
        {!loading && !error && filteredRoutes.length > 0 && (
          <ul className="flex flex-col gap-3">
            {filteredRoutes.map((route) => {
              const isSelected = selectedRouteId === route.id
              const isExpanded = expandedRouteId === route.id
              const detail = routeDetails[route.id]
              const stops = detail?.stops
                ?? (session?.activeRoute?.id === route.id ? session.activeRoute.stops : [])

              return (
                <li
                  key={route.id}
                  className={`edu-glass-card edu-glass-card--interactive flex flex-col gap-3 p-3 ${
                    isSelected ? 'ring-2 ring-hero-teal bg-catalog-soft/55' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 px-1 pt-0.5">
                    <div className="min-w-0">
                      <h2 className="font-display text-[18px] leading-snug font-semibold text-ink text-balance">
                        {route.name}
                      </h2>
                      <p className="mt-1 text-small font-semibold tabular-nums text-hero-ink">
                        {formatDistance(route.distanceMeters, lang)} · {t('teacher.stopsCount', { count: route.stopsCount })} · {formatDuration(route.durationSeconds, lang)}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 rounded-full bg-hero-mist px-2.5 py-0.5 text-caption font-bold text-hero-ink">
                      {t(`routes.theme.${route.theme}`)}
                    </span>
                  </div>

                  <p className="px-1 text-small text-ink-2 text-pretty">{route.description}</p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectRoute(route.id)}
                      aria-pressed={isSelected}
                      className={`edu-pressable inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-small font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                        isSelected ? 'edu-btn-primary' : 'edu-btn-glass'
                      }`}
                    >
                      {isSelected && <Check size={16} aria-hidden="true" />}
                      <span>{isSelected ? t('teacher.routePicker.selected') : t('teacher.routePicker.select')}</span>
                    </button>

                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedRouteId(isExpanded ? null : route.id)}
                      className="edu-btn-glass edu-pressable inline-flex min-h-11 items-center gap-1 rounded-full pl-4 pr-3.5 py-2 text-small font-semibold text-ink-2"
                    >
                      <span>{isExpanded ? t('teacher.routePicker.hideStops') : t('teacher.routePicker.viewStops')}</span>
                      {isExpanded ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="edu-hairline-t edu-reveal flex flex-col gap-2.5 pt-3">
                      <p className="px-1 text-caption font-bold uppercase tracking-wider text-hero-ink">
                        {t('teacher.routePicker.stopsHeader', { count: stops.length || route.stopsCount })}
                      </p>

                      {stops.length > 0 ? (
                        <>
                          <div className="grid grid-cols-2 gap-2 text-caption">
                            <div className="edu-glass-inset flex items-start gap-1.5 p-2.5">
                              <MapPin size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-hero-teal" />
                              <div className="min-w-0">
                                <p className="font-bold text-hero-ink">{t('teacher.routePicker.startLabel')}</p>
                                <p className="truncate font-normal text-ink">{stops[0]?.name}</p>
                              </div>
                            </div>
                            <div className="edu-glass-inset flex items-start gap-1.5 p-2.5">
                              <Flag size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-catalog-dark" />
                              <div className="min-w-0">
                                <p className="font-bold text-catalog-dark">{t('teacher.routePicker.endLabel')}</p>
                                <p className="truncate font-normal text-ink">{stops[stops.length - 1]?.name}</p>
                              </div>
                            </div>
                          </div>

                          <ol className="flex flex-col gap-1.5">
                            {stops.map((stop, idx) => {
                              const checked = !disabledStops[idx]
                              return (
                                <li
                                  key={`${stop.kind}-${stop.id}-${idx}`}
                                  className="flex min-h-11 items-center gap-2.5 rounded-control border border-catalog-line/60 bg-surface px-3 py-2"
                                >
                                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-hero-mist text-caption font-bold tabular-nums text-hero-ink">
                                    {idx + 1}
                                  </span>
                                  <Leaf size={14} aria-hidden="true" className="shrink-0 text-hero-teal" />
                                  <span className="min-w-0 flex-1 truncate text-small font-medium text-ink">
                                    {stop.name}
                                  </span>
                                  {isSelected && (
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleStopRequired(idx)}
                                      aria-label={stop.name}
                                      className="size-4 accent-catalog-dark"
                                    />
                                  )}
                                </li>
                              )
                            })}
                          </ol>
                        </>
                      ) : (
                        <p className="text-small text-muted">{t('teacher.routePicker.loading')}</p>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {saveError && (
          <p role="alert" className="rounded-panel border border-danger-strong/25 bg-surface px-4 py-3 text-small font-semibold text-danger-strong">
            {saveError}
          </p>
        )}

        <div className="mt-2 flex flex-col gap-2.5 pt-2">
          <EduButton
            variant="glass"
            block
            icon={ClipboardList}
            disabled={selectedRouteId === null || saving}
            onClick={() => void handleConfirm('quiz')}
          >
            {t('teacher.routePicker.saveAndCreateQuiz')}
          </EduButton>
          <EduButton
            block
            disabled={selectedRouteId === null || saving}
            onClick={() => void handleConfirm('panel')}
          >
            {saving
              ? t('teacher.routePicker.saving')
              : selectedRouteSummary
                ? `${t('teacher.routePicker.confirm')} · ${selectedRouteSummary.name}`
                : t('teacher.routePicker.confirm')}
          </EduButton>
        </div>
      </div>
    </div>
  )
}
