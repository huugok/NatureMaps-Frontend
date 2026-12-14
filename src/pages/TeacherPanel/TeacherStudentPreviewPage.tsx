import { BarChart3, BookOpen, ClipboardList, Eye, MapPin, Route as RouteIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { formatDistance, formatDuration } from '../../i18n/format'
import {
  fetchClassQuiz,
  fetchTeacherSession,
  readSelectedClassCode,
  type ClassQuizDetail,
  type ClassSessionSummary,
} from '../../services/education'
import { EduButton, TeacherHeader } from './TeacherChrome'

/**
 * Vista previa del panel que ve el alumno (desde el Panel del Profesor o el Resumen de clase).
 * Estética turquesa + liquid glass coherente con NatureMaps.
 */
export function TeacherStudentPreviewPage() {
  const { lang, t } = useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const classCode = searchParams.get('clase') ?? readSelectedClassCode() ?? ''

  const [session, setSession] = useState<ClassSessionSummary | null>(null)
  const [quiz, setQuiz] = useState<ClassQuizDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!classCode) {
      navigate('/profesor', { replace: true })
      return
    }
    const controller = new AbortController()
    Promise.all([
      fetchTeacherSession(classCode, controller.signal),
      fetchClassQuiz(classCode, controller.signal),
    ])
      .then(([sessionData, quizData]) => {
        if (controller.signal.aborted) return
        setSession(sessionData)
        setQuiz(quizData)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(t('teacher.loadError'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [classCode, navigate, t])

  const stops = session?.pedagogicalStops?.length
    ? session.pedagogicalStops.map((s) => s.name)
    : (session?.activeRoute?.stops.map((s) => s.name) ?? [])

  return (
    <div className="edu-surface flex min-h-full flex-col">
      <TeacherHeader
        title={session ? session.name : t('teacher.previewStudent')}
        subtitle={t('teacher.previewBanner')}
        backTo={classCode ? `/profesor?clase=${encodeURIComponent(classCode)}` : '/profesor'}
        actions={
          classCode ? (
            <button
              type="button"
              onClick={() => navigate(`/profesor/resultados?clase=${encodeURIComponent(classCode)}`)}
              className="edu-hero-glass edu-pressable inline-flex min-h-11 items-center gap-1.5 rounded-full pl-3.5 pr-4 py-1.5 text-caption font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <BarChart3 size={14} aria-hidden="true" />
              <span>{t('teacher.backToSummary')}</span>
            </button>
          ) : undefined
        }
      />

      <div className="-mt-4 relative z-10 flex flex-1 flex-col gap-4 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <div
          role="status"
          className="edu-glass-inset flex items-center gap-2 rounded-panel px-3.5 py-2.5 text-small font-semibold text-hero-ink"
        >
          <Eye size={16} aria-hidden="true" className="shrink-0" />
          <span>{t('teacher.previewBanner')}</span>
        </div>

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

        {!loading && !error && session && (
          <>
            <section className="edu-glass-card flex flex-col gap-3 p-3">
              <div className="flex items-center gap-2 px-1 pt-0.5">
                <span className="grid size-8 place-items-center rounded-full bg-hero-mist text-hero-ink">
                  <RouteIcon size={16} aria-hidden="true" />
                </span>
                <h2 className="font-display text-heading text-ink text-balance">{t('student.session.routeSection')}</h2>
              </div>

              {session.activeRoute ? (
                <>
                  <div className="edu-glass-inset p-3.5">
                    <p className="font-display text-[18px] font-semibold text-ink text-balance">{session.activeRoute.name}</p>
                    <p className="mt-1 text-small font-semibold tabular-nums text-hero-ink">
                      {formatDistance(session.activeRoute.distanceMeters, lang)} ·{' '}
                      {t('teacher.stopsCount', { count: stops.length })} ·{' '}
                      {formatDuration(session.activeRoute.durationSeconds, lang)}
                    </p>
                    {session.pedagogicalNotes && (
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-caption font-semibold text-catalog-night shadow-raised">
                        <BookOpen size={13} aria-hidden="true" className="shrink-0 text-hero-teal" />
                        <span>{session.pedagogicalNotes}</span>
                      </p>
                    )}
                  </div>

                  {stops.length > 0 && (
                    <ol className="flex flex-col gap-1.5">
                      {stops.map((name, idx) => (
                        <li
                          key={`${name}-${idx}`}
                          className="flex min-h-11 items-center gap-2.5 rounded-control border border-catalog-line/60 bg-surface px-3 py-2"
                        >
                          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-hero-mist text-caption font-bold tabular-nums text-hero-ink">
                            {idx + 1}
                          </span>
                          <MapPin size={14} aria-hidden="true" className="shrink-0 text-hero-teal" />
                          <span className="min-w-0 flex-1 text-small font-medium text-ink">{name}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </>
              ) : (
                <p className="edu-glass-inset rounded-card p-4 text-small text-muted">{t('student.session.noRoute')}</p>
              )}
            </section>

            <section className="edu-glass-card flex flex-col gap-3 rounded-panel p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-full bg-hero-mist text-hero-ink">
                  <ClipboardList size={16} aria-hidden="true" />
                </span>
                <h2 className="font-display text-heading text-ink">{t('student.session.quizSection')}</h2>
              </div>

              {quiz ? (
                <div className="flex flex-col gap-2.5">
                  <p className="font-display text-[17px] font-semibold text-ink">{quiz.title}</p>
                  <p className="text-small tabular-nums text-ink-2">
                    {quiz.questionCount === 1
                      ? t('teacher.quizQuestionSingle')
                      : t('teacher.quizQuestionsCount', { count: quiz.questionCount })}{' '}
                    · {t('teacher.quizMinPass', { min: quiz.minCorrectAnswers })}
                  </p>
                  <ol className="flex flex-col gap-2">
                    {quiz.questions.map((q, idx) => (
                      <li key={q.id} className="rounded-card border border-catalog-line/60 bg-surface px-3.5 py-2.5 text-small text-ink">
                        <span className="font-bold text-hero-ink">{idx + 1}.</span> {q.prompt}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <p className="edu-glass-inset rounded-card p-4 text-small text-muted">{t('student.session.noQuiz')}</p>
              )}
            </section>

            <div className="flex flex-col gap-2.5 pt-1">
              <EduButton
                block
                icon={BarChart3}
                to={`/profesor/resultados?clase=${encodeURIComponent(session.code)}`}
              >
                {t('teacher.backToSummary')}
              </EduButton>
              <EduButton
                variant="glass"
                block
                to={`/profesor?clase=${encodeURIComponent(session.code)}`}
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
