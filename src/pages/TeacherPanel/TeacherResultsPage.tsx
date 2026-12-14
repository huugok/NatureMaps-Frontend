import { CheckCircle2, Clock, Eye, Leaf, Sparkles, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { languageLocale } from '../../i18n/format'
import { fetchClassResults, readSelectedClassCode, type ClassResultsView, type StudentResultRow } from '../../services/education'
import { EduButton, TeacherHeader } from './TeacherChrome'

function formatScoreTen(score: number | null, lang: 'es' | 'va' | 'en'): string {
  if (score === null) return '—'
  return new Intl.NumberFormat(languageLocale(lang), {
    minimumFractionDigits: score % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(score)
}

/**
 * Resultados y Resumen de la Clase (PA 4257 + Mockup 1.3.3).
 * Estética turquesa + liquid glass coherente con el rediseño de NatureMaps.
 */
export function TeacherResultsPage() {
  const { lang, t } = useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const classCode = searchParams.get('clase') ?? readSelectedClassCode() ?? ''

  const [results, setResults] = useState<ClassResultsView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!classCode) {
      navigate('/profesor', { replace: true })
      return
    }
    const controller = new AbortController()
    fetchClassResults(classCode, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResults(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(t('teacher.loadError'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [classCode, navigate, t])

  const subtitle = results
    ? `${results.className} · ${results.routeName ? t('teacher.results.routeLabel', { name: results.routeName }) : t('teacher.results.noRoute')}`
    : undefined

  function routeStatusBadge(student: StudentResultRow) {
    if (student.routeStatus === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-hero-teal px-2.5 py-0.5 text-caption font-bold text-on-accent">
          <CheckCircle2 size={12} aria-hidden="true" />
          <span>{t('teacher.results.routeCompleted')}</span>
        </span>
      )
    }
    if (student.routeStatus === 'in_progress') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-hero-mist px-2.5 py-0.5 text-caption font-bold tabular-nums text-hero-ink">
          <Clock size={12} aria-hidden="true" />
          <span>
            {t('teacher.results.routeInProgress', {
              done: student.completedStopsCount,
              total: Math.max(student.totalStops, student.completedStopsCount),
            })}
          </span>
        </span>
      )
    }
    return (
      <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-caption font-bold text-muted ring-1 ring-catalog-line">
        {t('teacher.results.routeNotStarted')}
      </span>
    )
  }

  return (
    <div className="edu-surface flex min-h-full flex-col">
      <TeacherHeader
        title={t('teacher.results.title')}
        subtitle={subtitle}
        backTo={classCode ? `/profesor?clase=${encodeURIComponent(classCode)}` : '/profesor'}
      />

      <div className="-mt-4 relative z-10 flex flex-1 flex-col gap-4 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        {loading && (
          <p role="status" className="py-10 text-center text-small text-muted">
            {t('teacher.loading')}
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-panel bg-surface p-4 text-small font-semibold text-danger-strong shadow-raised">
            {error}
          </p>
        )}

        {!loading && !error && results && (
          <>
            {/* Barra de progreso global de la ruta (transform: scaleX en GPU, sin animar width) */}
            <section className="edu-glass-card flex flex-col gap-2.5 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-body font-bold text-ink text-balance">
                  {t('teacher.results.routeCompletedTitle')}
                </h2>
                <span className="font-display text-heading font-bold tabular-nums text-hero-ink">
                  {results.summary.averageRouteCompletionRate}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={results.summary.averageRouteCompletionRate}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t('teacher.results.routeCompletedTitle')}
                className="h-3 w-full overflow-hidden rounded-full bg-hero-mist"
              >
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-hero-mid to-catalog-dark transition-transform duration-200 ease-out"
                  style={{ transform: `scaleX(${Math.min(100, Math.max(0, results.summary.averageRouteCompletionRate)) / 100})` }}
                />
              </div>
              {results.totalStops > 0 && (
                <p className="text-small text-ink-2">
                  {t('teacher.results.averageStop', {
                    avg: Math.round(results.summary.averageStopsReached),
                    total: results.totalStops,
                  })}
                </p>
              )}
            </section>

            {/* 4 tarjetas KPI (2x2) */}
            <section className="grid grid-cols-2 gap-3" aria-label={t('teacher.results.title')}>
              <div className="edu-glass-card p-4">
                <p className="font-display text-[26px] leading-tight font-bold tabular-nums text-catalog-night">
                  {results.summary.participationRate}%
                </p>
                <p className="mt-1 text-caption font-medium text-hero-ink">
                  {t('teacher.results.participation')}
                </p>
              </div>
              <div className="edu-glass-card p-4">
                <p className="font-display text-[26px] leading-tight font-bold tabular-nums text-hero-teal">
                  {results.summary.averageScoreTen !== null
                    ? `${formatScoreTen(results.summary.averageScoreTen, lang)}/10`
                    : '—'}
                </p>
                <p className="mt-1 text-caption font-medium text-hero-ink">
                  {t('teacher.results.avgScore')}
                </p>
              </div>
              <div className="edu-glass-card p-4">
                <p className="font-display text-[26px] leading-tight font-bold tabular-nums text-catalog-night">
                  {results.summary.speciesDiscoveredCount}/{results.summary.totalSpeciesCount}
                </p>
                <p className="mt-1 text-caption font-medium text-hero-ink">
                  {t('teacher.results.speciesFound')}
                </p>
              </div>
              <div className="edu-glass-card p-4">
                <p className="font-display text-[26px] leading-tight font-bold tabular-nums text-hero-ink">
                  {results.summary.completedRouteRate}%
                </p>
                <p className="mt-1 text-caption font-medium text-hero-ink">
                  {t('teacher.results.fullRoute')}
                </p>
              </div>
            </section>

            {/* Desglose de calificaciones por alumno (PA 4257) */}
            <section
              aria-labelledby="student-grades-heading"
              className="edu-glass-card flex flex-col gap-3 p-3"
            >
              <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-full bg-hero-mist text-hero-ink">
                    <Users size={16} aria-hidden="true" />
                  </span>
                  <h2 id="student-grades-heading" className="font-display text-heading text-ink text-balance">
                    {t('teacher.results.studentsSection')}
                  </h2>
                </div>
                {results.quiz && (
                  <span className="inline-flex items-center rounded-full bg-hero-mist px-2.5 py-0.5 text-caption font-bold tabular-nums text-hero-ink">
                    {results.summary.submittedCount}/{results.summary.totalStudents}
                  </span>
                )}
              </div>

              {results.quiz && (
                <p className="px-1 text-small text-ink-2">
                  <span className="font-semibold text-ink">{results.quiz.title}</span> ·{' '}
                  {t('teacher.quizMinPass', { min: results.quiz.minCorrectAnswers })}
                </p>
              )}

              {results.students.length === 0 ? (
                <p className="edu-glass-inset p-4 text-center text-small text-muted">
                  {t('teacher.results.noStudents')}
                </p>
              ) : (
                <ul className="flex flex-col rounded-control border border-catalog-line/60 bg-surface">
                  {results.students.map((student, idx) => (
                    <li
                      key={student.id}
                      className={`flex flex-col gap-2 px-3.5 py-3 ${idx > 0 ? 'edu-hairline-t' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-ink break-words">{student.fullName}</p>
                          <p className="truncate text-caption font-normal text-muted">{student.email}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          {student.quizSubmitted && student.scoreTen !== null ? (
                            <div className="flex flex-col items-end gap-0.5">
                              <span className="font-display text-[17px] font-bold tabular-nums text-catalog-night">
                                {formatScoreTen(student.scoreTen, lang)}/10
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                                  student.passed
                                    ? 'bg-hero-mist text-hero-ink'
                                    : 'bg-surface text-danger-strong ring-1 ring-danger-strong/30'
                                }`}
                              >
                                {student.correctCount}/{student.totalQuestions} ·{' '}
                                {student.passed ? t('teacher.results.passed') : t('teacher.results.failed')}
                              </span>
                            </div>
                          ) : (
                            <span className="inline-flex rounded-full bg-catalog-soft px-2.5 py-1 text-caption font-semibold text-muted ring-1 ring-catalog-line/70">
                              {t('teacher.results.quizPending')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-caption font-medium text-muted">
                          {t('teacher.results.colRoute')}
                        </span>
                        {routeStatusBadge(student)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Especies descubiertas por la clase */}
            {results.speciesDiscovery.length > 0 && (
              <section
                aria-labelledby="species-discovery-heading"
                className="edu-glass-card flex flex-col gap-3 rounded-panel p-4"
              >
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-full bg-hero-mist text-hero-ink">
                    <Leaf size={16} aria-hidden="true" />
                  </span>
                  <h2 id="species-discovery-heading" className="font-display text-heading text-ink">
                    {t('teacher.results.speciesSection')}
                  </h2>
                </div>

                <ul className="flex flex-col gap-2.5">
                  {results.speciesDiscovery.map((entry) => (
                    <li key={entry.name} className="flex items-center gap-3">
                      <span className="w-28 shrink-0 truncate text-small font-medium text-ink">
                        {entry.name}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-hero-mist">
                        <div
                          className="h-full w-full origin-left rounded-full bg-gradient-to-r from-hero-mid to-hero-teal transition-transform duration-200 ease-out"
                          style={{ transform: `scaleX(${Math.min(100, Math.max(0, entry.percentage)) / 100})` }}
                        />
                      </div>
                      <span className="w-11 shrink-0 text-right text-caption font-bold tabular-nums text-catalog-night">
                        {entry.percentage}%
                      </span>
                    </li>
                  ))}
                </ul>

                <p className="inline-flex items-center gap-1.5 text-caption font-normal text-hero-ink">
                  <Sparkles size={13} aria-hidden="true" />
                  <span>{t('teacher.results.speciesFootnote')}</span>
                </p>
              </section>
            )}

            <div className="flex flex-col gap-2.5 pt-2">
              <EduButton
                variant="glass"
                block
                icon={Eye}
                to={`/profesor/vista-alumno?clase=${encodeURIComponent(results.classCode)}`}
              >
                {t('teacher.previewStudent')}
              </EduButton>
              <EduButton
                block
                to={`/profesor?clase=${encodeURIComponent(results.classCode)}`}
              >
                {t('teacher.results.backToPanel')}
              </EduButton>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
