import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Leaf,
  LogOut,
  MapPin,
  Route as RouteIcon,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { formatDistance, formatDuration, languageLocale } from '../../i18n/format'
import {
  fetchStudentSession,
  fetchStudentSummary,
  submitStudentQuiz,
  updateStudentProgress,
  type StudentClassSummaryView,
  type StudentSessionView,
  type StudentSubmissionView,
} from '../../services/education'
import { EduButton } from '../TeacherPanel/TeacherChrome'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/**
 * Sesión Educativa del Alumno (PA 4256 Observación + Mockup 1.3.3).
 * Estética turquesa + liquid glass coherente con Inicio y Acceso.
 */
export function StudentSessionPage() {
  const { lang, setMode, t } = useApp()
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const [session, setSession] = useState<StudentSessionView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [completedStops, setCompletedStops] = useState<string[]>([])
  const [routeCompleted, setRouteCompleted] = useState(false)
  const [progressBusy, setProgressBusy] = useState(false)

  const [quizOpen, setQuizOpen] = useState(false)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [quizError, setQuizError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submission, setSubmission] = useState<StudentSubmissionView | null>(null)

  const [summaryOpen, setSummaryOpen] = useState(false)
  const [classSummary, setClassSummary] = useState<StudentClassSummaryView | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)

  const isStudent = user?.role === 'alumno'

  useEffect(() => {
    if (!isStudent) return
    const controller = new AbortController()
    fetchStudentSession(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        setSession(data)
        setCompletedStops(data.progress.completedStops)
        setRouteCompleted(data.progress.routeStatus === 'completed')
        setSubmission(data.submission)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(t('student.session.error'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [isStudent, t])

  if (!isStudent) return <Navigate to="/" replace />

  const stopNames = session?.classSession.pedagogicalStops?.length
    ? session.classSession.pedagogicalStops.map((s) => s.name)
    : (session?.activeRoute?.stops.map((s) => s.name) ?? [])

  async function persistProgress(nextStops: string[], forceCompleted = false) {
    setProgressBusy(true)
    const isComplete = forceCompleted || (stopNames.length > 0 && nextStops.length >= stopNames.length)
    const nextStatus = isComplete ? 'completed' : nextStops.length > 0 ? 'in_progress' : 'not_started'
    setCompletedStops(nextStops)
    setRouteCompleted(isComplete)
    try {
      const updated = await updateStudentProgress(nextStops, nextStatus)
      setCompletedStops(updated.completedStops)
      setRouteCompleted(updated.routeStatus === 'completed')
    } catch {
      /* mantiene estado local optimista */
    } finally {
      setProgressBusy(false)
    }
  }

  function toggleStop(name: string) {
    const exists = completedStops.includes(name)
    const next = exists ? completedStops.filter((s) => s !== name) : [...completedStops, name]
    void persistProgress(next)
  }

  async function handleSubmitQuiz(event: FormEvent) {
    event.preventDefault()
    if (!session?.quiz) return
    const total = session.quiz.questions.length
    const list: number[] = []
    for (let i = 0; i < total; i += 1) {
      const choice = answers[i]
      if (choice === undefined) {
        setQuizError(t('student.session.answerAllError'))
        return
      }
      list.push(choice)
    }
    setQuizError(null)
    setSubmitting(true)
    try {
      const result = await submitStudentQuiz(list)
      setSubmission(result)
      setQuizOpen(false)
      setRouteCompleted(true)
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : t('auth.error.generic'))
    } finally {
      setSubmitting(false)
    }
  }

  async function openClassSummary() {
    setSummaryOpen(true)
    setSummaryLoading(true)
    try {
      const data = await fetchStudentSummary()
      setClassSummary(data)
    } catch {
      /* mantiene último resumen si existe */
    } finally {
      setSummaryLoading(false)
    }
  }

  async function handleSignOut() {
    setMode(null)
    await signOut()
    navigate('/', { replace: true })
  }

  const formattedScore = submission
    ? new Intl.NumberFormat(languageLocale(lang), {
        minimumFractionDigits: submission.scoreTen % 1 === 0 ? 0 : 1,
        maximumFractionDigits: 1,
      }).format(submission.scoreTen)
    : null

  if (summaryOpen) {
    const avgScoreFormatted = classSummary?.summary.averageScoreTen != null
      ? new Intl.NumberFormat(languageLocale(lang), {
          minimumFractionDigits: classSummary.summary.averageScoreTen % 1 === 0 ? 0 : 1,
          maximumFractionDigits: 1,
        }).format(classSummary.summary.averageScoreTen)
      : null

    return (
      <div className="edu-surface flex min-h-full flex-col">
        <header className="home-hero shrink-0 px-4 pt-[calc(env(safe-area-inset-top)+var(--app-top-inset)+1.1rem)] pb-11 text-on-accent">
          <div aria-hidden="true" className="home-hero-fade" />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSummaryOpen(false)}
              aria-label={t('student.summary.backToStudent')}
              className="edu-hero-glass edu-pressable grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ArrowLeft size={19} aria-hidden="true" />
            </button>
            <span className="edu-hero-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-caption font-bold">
              <GraduationCap size={14} aria-hidden="true" />
              <span>{t('teacher.modeBadge')}</span>
            </span>
          </div>
          <h1 className="mt-5 font-display text-[30px] leading-[1.12] font-light text-on-accent">
            {t('teacher.results.title')}
          </h1>
          <p className="mt-1.5 text-small font-medium text-on-accent/90">
            {user.className}
            {classSummary?.routeName ? ` · ${t('teacher.results.routeLabel', { name: classSummary.routeName })}` : ''}
          </p>
        </header>

        <div className="-mt-4 relative z-10 flex flex-1 flex-col gap-4 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          {summaryLoading && !classSummary ? (
            <p role="status" className="py-10 text-center text-small text-muted">
              {t('student.session.loading')}
            </p>
          ) : classSummary && (
            <>
              <section className="edu-glass-card flex flex-col gap-2.5 rounded-panel p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-body font-bold text-ink">{t('teacher.results.routeCompletedTitle')}</h2>
                  <span className="font-display text-heading font-bold tabular-nums text-hero-ink">
                    {classSummary.summary.averageRouteCompletionRate}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={classSummary.summary.averageRouteCompletionRate}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-3 w-full overflow-hidden rounded-full bg-hero-mist"
                >
                  <div
                    className="h-full w-full origin-left rounded-full bg-gradient-to-r from-hero-mid to-catalog-dark transition-transform duration-200 ease-out"
                    style={{ transform: `scaleX(${Math.min(100, Math.max(0, classSummary.summary.averageRouteCompletionRate)) / 100})` }}
                  />
                </div>
                {classSummary.totalStops > 0 && (
                  <p className="text-small text-ink-2">
                    {t('teacher.results.averageStop', {
                      avg: Math.round(classSummary.summary.averageStopsReached),
                      total: classSummary.totalStops,
                    })}
                  </p>
                )}
              </section>

              <section className="grid grid-cols-2 gap-3">
                <div className="edu-glass-card rounded-panel p-4">
                  <p className="font-display text-[26px] font-bold tabular-nums text-catalog-night">
                    {classSummary.summary.participationRate}%
                  </p>
                  <p className="mt-1 text-caption font-medium text-hero-ink">{t('teacher.results.participation')}</p>
                </div>
                <div className="edu-glass-card rounded-panel p-4">
                  <p className="font-display text-[26px] font-bold tabular-nums text-hero-teal">
                    {avgScoreFormatted ? `${avgScoreFormatted}/10` : '—'}
                  </p>
                  <p className="mt-1 text-caption font-medium text-hero-ink">{t('teacher.results.avgScore')}</p>
                </div>
                <div className="edu-glass-card rounded-panel p-4">
                  <p className="font-display text-[26px] font-bold tabular-nums text-catalog-night">
                    {classSummary.summary.speciesDiscoveredCount}/{classSummary.summary.totalSpeciesCount}
                  </p>
                  <p className="mt-1 text-caption font-medium text-hero-ink">{t('teacher.results.speciesFound')}</p>
                </div>
                <div className="edu-glass-card rounded-panel p-4">
                  <p className="font-display text-[26px] font-bold tabular-nums text-hero-ink">
                    {classSummary.summary.completedRouteRate}%
                  </p>
                  <p className="mt-1 text-caption font-medium text-hero-ink">{t('teacher.results.fullRoute')}</p>
                </div>
              </section>

              {classSummary.speciesDiscovery.length > 0 && (
                <section className="edu-glass-card flex flex-col gap-3 rounded-panel p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid size-8 place-items-center rounded-full bg-hero-mist text-hero-ink">
                      <Leaf size={16} aria-hidden="true" />
                    </span>
                    <h2 className="font-display text-heading text-ink">{t('teacher.results.speciesSection')}</h2>
                  </div>
                  <ul className="flex flex-col gap-2.5">
                    {classSummary.speciesDiscovery.map((entry) => (
                      <li key={entry.name} className="flex items-center gap-3">
                        <span className="w-28 shrink-0 truncate text-small font-medium text-ink">{entry.name}</span>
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
                  <p className="text-caption font-normal text-hero-ink">{t('teacher.results.speciesFootnote')}</p>
                </section>
              )}

              <div className="edu-glass-inset flex items-start gap-2.5 rounded-panel px-3.5 py-3 text-small text-catalog-night">
                <AlertTriangle size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-hero-ink" />
                <p>{t('student.summary.privacyNotice')}</p>
              </div>
            </>
          )}

          <div className="mt-auto pt-2">
            <EduButton block onClick={() => setSummaryOpen(false)}>
              {t('student.summary.backToStudent')}
            </EduButton>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="edu-surface flex min-h-full flex-col">
      <header className="home-hero shrink-0 px-4 pt-[calc(env(safe-area-inset-top)+var(--app-top-inset)+1.1rem)] pb-11 text-on-accent">
        <div aria-hidden="true" className="home-hero-fade" />
        <div className="flex items-center justify-between gap-2">
          <span className="edu-hero-glass inline-flex min-w-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-caption font-bold">
            <GraduationCap size={14} aria-hidden="true" className="shrink-0" />
            <span className="truncate">
              {t('student.session.classBadge', { className: user.className, code: user.classCode })}
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openClassSummary()}
              className="edu-hero-glass edu-pressable inline-flex min-h-11 items-center gap-1.5 rounded-full pl-3 pr-3.5 py-1.5 text-caption font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <BarChart3 size={14} aria-hidden="true" />
              <span>{t('student.summary.openBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label={t('auth.logout')}
              className="edu-hero-glass edu-pressable grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </div>

        <h1 className="mt-5 font-display text-[30px] leading-[1.12] font-light text-on-accent">
          {t('student.session.greeting', { name: user.firstName })}
        </h1>
        <p className="mt-1.5 text-small font-medium text-on-accent/90">
          {t('auth.student.welcome', { name: user.firstName, className: user.className, code: user.classCode })}
        </p>
      </header>

      <div className="-mt-4 relative z-10 flex flex-1 flex-col gap-4 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        {loading && (
          <p role="status" className="py-10 text-center text-small text-muted">
            {t('student.session.loading')}
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-panel bg-surface p-4 text-small font-semibold text-danger-strong shadow-raised">
            {error}
          </p>
        )}

        {!loading && !error && session && (
          <>
            {/* Ruta asignada por el profesor */}
            <section
              aria-labelledby="student-route-heading"
              className="edu-glass-card flex flex-col gap-3 rounded-panel p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-full bg-hero-mist text-hero-ink">
                    <RouteIcon size={16} aria-hidden="true" />
                  </span>
                  <h2 id="student-route-heading" className="font-display text-heading text-ink">
                    {t('student.session.routeSection')}
                  </h2>
                </div>
                {routeCompleted && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-hero-teal px-2.5 py-0.5 text-caption font-bold text-on-accent">
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>{t('student.session.routeDoneBadge')}</span>
                  </span>
                )}
              </div>

              {session.activeRoute ? (
                <>
                  <div className="edu-glass-inset rounded-card p-3.5">
                    <p className="font-display text-[18px] font-semibold text-ink">
                      {session.activeRoute.name}
                    </p>
                    <p className="mt-1 text-small font-semibold tabular-nums text-hero-ink">
                      {formatDistance(session.activeRoute.distanceMeters, lang)} ·{' '}
                      {t('teacher.stopsCount', { count: stopNames.length })} ·{' '}
                      {formatDuration(session.activeRoute.durationSeconds, lang)}
                    </p>
                    {session.classSession.pedagogicalNotes && (
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-caption font-semibold text-catalog-night shadow-raised">
                        <BookOpen size={13} aria-hidden="true" className="shrink-0 text-hero-teal" />
                        <span>{session.classSession.pedagogicalNotes}</span>
                      </p>
                    )}
                  </div>

                  {stopNames.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <p className="text-caption font-bold tabular-nums text-hero-ink">
                        {t('student.session.stopsProgress', { done: completedStops.length, total: stopNames.length })}
                      </p>
                      <ul className="flex flex-col gap-1.5">
                        {stopNames.map((name, idx) => {
                          const done = completedStops.includes(name)
                          return (
                            <li key={`${name}-${idx}`}>
                              <button
                                type="button"
                                disabled={progressBusy}
                                onClick={() => toggleStop(name)}
                                aria-pressed={done}
                                className={`edu-pressable flex min-h-11 w-full items-center gap-2.5 rounded-control border px-3 py-2 text-left font-medium ${
                                  done
                                    ? 'border-hero-teal bg-hero-mist/60 text-catalog-night'
                                    : 'border-catalog-line/60 bg-surface text-ink'
                                }`}
                              >
                                <span
                                  className={`grid size-6 shrink-0 place-items-center rounded-full text-caption font-bold ${
                                    done ? 'edu-btn-primary' : 'bg-catalog-soft text-hero-ink'
                                  }`}
                                >
                                  {done ? <Check size={13} aria-hidden="true" /> : idx + 1}
                                </span>
                                <MapPin size={14} aria-hidden="true" className="shrink-0 text-hero-teal" />
                                <span className="min-w-0 flex-1 text-small font-medium">{name}</span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>

                      {!routeCompleted && (
                        <EduButton
                          variant="glass"
                          size="sm"
                          block
                          disabled={progressBusy}
                          onClick={() => void persistProgress(stopNames, true)}
                        >
                          {t('student.session.markAllDone')}
                        </EduButton>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="edu-glass-inset rounded-card p-4 text-small text-muted">
                  {t('student.session.noRoute')}
                </p>
              )}
            </section>

            {/* Test final de la sesión */}
            <section
              aria-labelledby="student-quiz-heading"
              className="edu-glass-card flex flex-col gap-3 rounded-panel p-4"
            >
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-full bg-hero-mist text-hero-ink">
                  <ClipboardList size={16} aria-hidden="true" />
                </span>
                <h2 id="student-quiz-heading" className="font-display text-heading text-ink">
                  {t('student.session.quizSection')}
                </h2>
              </div>

              {!session.quiz ? (
                <p className="edu-glass-inset rounded-card p-4 text-small text-muted">
                  {t('student.session.noQuiz')}
                </p>
              ) : submission ? (
                <div
                  role="status"
                  className="edu-glass-inset flex flex-col gap-2 rounded-card p-4"
                >
                  <div className="flex items-center gap-2 font-display text-heading text-catalog-night">
                    <Award size={20} aria-hidden="true" className="text-hero-teal" />
                    <span>{t('student.session.resultTitle')}</span>
                  </div>
                  <p className="text-body font-bold tabular-nums text-ink">
                    {t('student.session.resultScore', {
                      correct: submission.correctCount,
                      total: submission.totalQuestions,
                      score: formattedScore ?? submission.scoreTen,
                    })}
                  </p>
                  <p className="text-small font-semibold text-hero-ink">
                    {submission.passed
                      ? t('student.session.resultPassed')
                      : t('student.session.resultFailed', { min: submission.minCorrectAnswers })}
                  </p>
                </div>
              ) : !quizOpen ? (
                <div className="edu-glass-inset flex flex-col gap-3 rounded-card p-4">
                  <div>
                    <p className="font-display text-[17px] font-semibold text-ink">{session.quiz.title}</p>
                    <p className="mt-1 text-small tabular-nums text-ink-2">
                      {session.quiz.questions.length === 1
                        ? t('teacher.quizQuestionSingle')
                        : t('teacher.quizQuestionsCount', { count: session.quiz.questions.length })}{' '}
                      · {t('teacher.quizMinPass', { min: session.quiz.minCorrectAnswers })}
                    </p>
                  </div>
                  <EduButton block onClick={() => setQuizOpen(true)}>
                    {t('student.session.startQuiz')}
                  </EduButton>
                </div>
              ) : (
                <form onSubmit={handleSubmitQuiz} className="flex flex-col gap-4">
                  <p className="font-display text-[17px] font-semibold text-ink">{session.quiz.title}</p>

                  {session.quiz.questions.map((question, qIndex) => (
                    <fieldset
                      key={question.id}
                      className="edu-glass-inset flex flex-col gap-2 rounded-card p-3.5"
                    >
                      <legend className="text-small font-bold text-ink">
                        {qIndex + 1}. {question.prompt}
                      </legend>
                      <div className="mt-1 flex flex-col gap-2">
                        {question.options.map((opt, optIndex) => {
                          const selected = answers[qIndex] === optIndex
                          const letter = LETTERS[optIndex] ?? String(optIndex + 1)
                          return (
                            <button
                              key={optIndex}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => {
                                setAnswers((current) => ({ ...current, [qIndex]: optIndex }))
                                if (quizError) setQuizError(null)
                              }}
                              className={`edu-pressable flex min-h-11 items-center gap-2.5 rounded-control border px-3 py-2 text-left font-medium ${
                                selected
                                  ? 'border-hero-teal bg-hero-mist/80 text-catalog-night'
                                  : 'border-catalog-line/60 bg-surface text-ink'
                              }`}
                            >
                              <span
                                className={`grid size-7 shrink-0 place-items-center rounded-full text-caption font-bold ${
                                  selected ? 'edu-btn-primary' : 'bg-catalog-soft text-hero-ink'
                                }`}
                              >
                                {letter}
                              </span>
                              <span className="text-small">{opt}</span>
                            </button>
                          )
                        })}
                      </div>
                    </fieldset>
                  ))}

                  {quizError && (
                    <p role="alert" className="rounded-card border border-danger-strong/25 bg-surface px-3.5 py-2.5 text-small font-semibold text-danger-strong">
                      {quizError}
                    </p>
                  )}

                  <EduButton type="submit" block disabled={submitting}>
                    {submitting ? t('student.session.submitting') : t('student.session.submitQuiz')}
                  </EduButton>
                </form>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
