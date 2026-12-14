import {
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Compass,
  Copy,
  Edit3,
  Eye,
  LogOut,
  MapPin,
  Plus,
  Route as RouteIcon,
  Settings2,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { formatDistance, formatDuration } from '../../i18n/format'
import {
  addClassStudent,
  createTeacherSession,
  fetchClassStudents,
  fetchTeacherSessions,
  readSelectedClassCode,
  removeClassStudent,
  storeSelectedClassCode,
  updateTeacherSession,
  type ClassSessionSummary,
  type ClassStudent,
} from '../../services/education'
import { DEFAULT_PERSONAL_MODE, PERSONAL_MODES } from '../Auth/destination'
import { EduButton, TeacherHeader } from './TeacherChrome'

type LoadState = 'loading' | 'ready' | 'error'

/**
 * Panel del Profesor (NM-31 · PA 4254, 4255, 4256, 4257).
 * Estética turquesa + liquid glass alineada con Inicio y Acceso.
 */
export function TeacherPanelPage() {
  const { lang, setMode, t } = useApp()
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [sessions, setSessions] = useState<ClassSessionSummary[]>([])
  const [selectedCode, setSelectedCode] = useState<string | null>(() => searchParams.get('clase') ?? readSelectedClassCode())
  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)

  const [creatingOpen, setCreatingOpen] = useState(false)
  const [newClassName, setNewClassName] = useState('')
  const [newClassCode, setNewClassCode] = useState('')
  const [creatingBusy, setCreatingBusy] = useState(false)

  const [confirmRemoveRoute, setConfirmRemoveRoute] = useState(false)
  const [removingRoute, setRemovingRoute] = useState(false)

  const [studentsOpen, setStudentsOpen] = useState(false)
  const [students, setStudents] = useState<ClassStudent[]>([])
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [studentEmail, setStudentEmail] = useState('')
  const [addingStudent, setAddingStudent] = useState(false)

  const loadSessions = useCallback(async (signal?: AbortSignal) => {
    try {
      const list = await fetchTeacherSessions(signal)
      if (signal?.aborted) return
      setSessions(list)
      setLoadState('ready')
    } catch {
      if (!signal?.aborted) setLoadState('error')
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadSessions(controller.signal)
    return () => controller.abort()
  }, [loadSessions])

  const activeSession = useMemo(() => {
    if (sessions.length === 0) return null
    if (selectedCode) {
      const match = sessions.find((s) => s.code === selectedCode)
      if (match) return match
    }
    return sessions[sessions.length - 1] ?? sessions[0] ?? null
  }, [sessions, selectedCode])

  useEffect(() => {
    if (!activeSession) return
    storeSelectedClassCode(activeSession.code)
  }, [activeSession])

  useEffect(() => {
    if (!studentsOpen || !activeSession) return
    const controller = new AbortController()
    fetchClassStudents(activeSession.code, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) setStudents(list)
      })
      .catch(() => {
        if (!controller.signal.aborted) setStudents([])
      })
      .finally(() => {
        if (!controller.signal.aborted) setStudentsLoading(false)
      })
    return () => controller.abort()
  }, [studentsOpen, activeSession])

  function selectSession(code: string) {
    setSelectedCode(code)
    storeSelectedClassCode(code)
    setSearchParams({ clase: code }, { replace: true })
    setConfirmRemoveRoute(false)
    setActionError(null)
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard?.writeText(code)
      setCopiedCode(true)
      window.setTimeout(() => setCopiedCode(false), 1600)
    } catch {
      /* portapapeles no disponible */
    }
  }

  async function handleCreateSession(event: FormEvent) {
    event.preventDefault()
    if (newClassName.trim().length === 0) {
      setActionError(t('auth.error.required'))
      return
    }
    setActionError(null)
    setCreatingBusy(true)
    try {
      const created = await createTeacherSession({
        name: newClassName.trim(),
        ...(newClassCode.trim().length > 0 ? { code: newClassCode.trim() } : {}),
      })
      setSessions((current) => [...current, created])
      selectSession(created.code)
      setNewClassName('')
      setNewClassCode('')
      setCreatingOpen(false)
      setFeedback(t('teacher.newSessionCreated', { name: created.name }))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('auth.error.generic'))
    } finally {
      setCreatingBusy(false)
    }
  }

  async function handleRemoveRoute() {
    if (!activeSession) return
    setRemovingRoute(true)
    setActionError(null)
    try {
      const updated = await updateTeacherSession(activeSession.code, { activeRouteId: null })
      setSessions((current) => current.map((s) => (s.code === updated.code ? updated : s)))
      setConfirmRemoveRoute(false)
      setFeedback(t('teacher.routeRemoved'))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('auth.error.generic'))
    } finally {
      setRemovingRoute(false)
    }
  }

  async function handleAddStudent(event: FormEvent) {
    event.preventDefault()
    if (!activeSession) return
    setActionError(null)
    setAddingStudent(true)
    try {
      const added = await addClassStudent(activeSession.code, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: studentEmail.trim(),
      })
      setStudents((current) => [...current, added])
      setSessions((current) =>
        current.map((s) => (s.code === activeSession.code ? { ...s, students: s.students + 1 } : s)),
      )
      setFirstName('')
      setLastName('')
      setStudentEmail('')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('auth.error.generic'))
    } finally {
      setAddingStudent(false)
    }
  }

  async function handleRemoveStudent(studentId: number) {
    if (!activeSession) return
    setActionError(null)
    try {
      await removeClassStudent(activeSession.code, studentId)
      setStudents((current) => current.filter((s) => s.id !== studentId))
      setSessions((current) =>
        current.map((s) => (s.code === activeSession.code ? { ...s, students: Math.max(0, s.students - 1) } : s)),
      )
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('auth.error.generic'))
    }
  }

  function handleSwitchToPersonal() {
    const personalMode = user?.kind === 'user' && user.mode && PERSONAL_MODES.includes(user.mode)
      ? user.mode
      : DEFAULT_PERSONAL_MODE
    setMode(personalMode)
    navigate('/inicio', { replace: true })
  }

  async function handleSignOut() {
    storeSelectedClassCode(null)
    setMode(null)
    await signOut()
    navigate('/', { replace: true })
  }

  const activeRoute = activeSession?.activeRoute ?? null
  const activeQuiz = activeSession?.activeQuiz ?? null
  // Una sola acción primaria por vista (emil-design-foundations): resalta el siguiente paso lógico.
  const primaryStep: 'route' | 'quiz' | 'results' = !activeRoute
    ? 'route'
    : !activeQuiz
      ? 'quiz'
      : 'results'
  const quizCountLabel = activeQuiz
    ? (activeQuiz.questionCount === 1
      ? t('teacher.quizQuestionSingle')
      : t('teacher.quizQuestionsCount', { count: activeQuiz.questionCount }))
    : null

  return (
    <div className="edu-surface flex min-h-full flex-col">
      <TeacherHeader
        title={t('teacher.panelTitle')}
        subtitle={user ? `${user.name} · ${t('teacher.panelSubtitle')}` : t('teacher.panelSubtitle')}
        actions={
          <>
            <button
              type="button"
              onClick={handleSwitchToPersonal}
              aria-label={t('teacher.switchToPersonal')}
              title={t('teacher.switchToPersonal')}
              className="edu-hero-glass edu-pressable grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Compass size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label={t('auth.logout')}
              title={t('auth.logout')}
              className="edu-hero-glass edu-pressable grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <LogOut size={18} aria-hidden="true" />
            </button>
          </>
        }
      />

      <div className="-mt-4 relative z-10 flex flex-1 flex-col gap-4 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        {feedback && (
          <div
            role="status"
            className="edu-glass-inset edu-reveal flex items-center justify-between gap-3 px-4 py-2.5 text-small font-semibold text-catalog-dark"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label={t('common.close')}
              className="edu-pressable grid size-11 shrink-0 place-items-center rounded-full text-catalog-dark hover:bg-surface/70"
            >
              ×
            </button>
          </div>
        )}

        {actionError && (
          <p
            role="alert"
            className="rounded-panel border border-danger-strong/25 bg-surface px-4 py-3 text-small font-semibold text-danger-strong shadow-raised"
          >
            {actionError}
          </p>
        )}

        {loadState === 'loading' && (
          <div role="status" className="flex flex-col gap-4">
            <div className="h-[236px] animate-pulse rounded-[22px] bg-catalog-soft/70" />
            <div className="h-[228px] animate-pulse rounded-[22px] bg-catalog-soft/70" />
            <div className="h-[196px] animate-pulse rounded-[22px] bg-catalog-soft/70" />
            <p className="text-center text-small text-muted">{t('teacher.loading')}</p>
          </div>
        )}

        {loadState === 'error' && (
          <div className="edu-glass-card flex flex-col items-center gap-3 rounded-panel p-6 text-center">
            <p className="text-body text-ink">{t('teacher.loadError')}</p>
            <EduButton size="sm" onClick={() => { setLoadState('loading'); void loadSessions() }}>
              {t('teacher.retry')}
            </EduButton>
          </div>
        )}

        {loadState === 'ready' && (
          <>
            {/* Selector de sesiones + botón Nueva sesión de clase (PA 4257) */}
            <section aria-label={t('teacher.sessionsLabel')} className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption font-bold uppercase tracking-wider text-hero-ink">
                  {t('teacher.sessionsLabel')}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingOpen((open) => !open)
                    setActionError(null)
                  }}
                  className="edu-btn-glass edu-pressable inline-flex min-h-11 items-center gap-1.5 rounded-full pl-3.5 pr-4 py-2 text-small font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>{t('teacher.newSession')}</span>
                </button>
              </div>

              {sessions.length > 1 && (
                <div className="route-carousel flex gap-2 pb-1">
                  {sessions.map((session) => {
                    const selected = activeSession?.code === session.code
                    return (
                      <button
                        key={session.code}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => selectSession(session.code)}
                        className={`route-carousel__item edu-pressable inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 py-2 text-small font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                          selected
                            ? 'edu-btn-primary'
                            : 'edu-btn-glass text-ink-2'
                        }`}
                      >
                        <span>{session.name}</span>
                        <span className={`text-caption tabular-nums ${selected ? 'text-on-accent/85' : 'text-muted'}`}>
                          {session.code}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              {creatingOpen && (
                <form
                  onSubmit={handleCreateSession}
                  className="edu-glass-card edu-reveal flex flex-col gap-3 p-3"
                >
                  <div>
                    <h2 className="font-display text-heading text-ink">{t('teacher.newSessionTitle')}</h2>
                    <p className="mt-0.5 text-small text-muted">{t('teacher.newSessionSubtitle')}</p>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="new-session-name" className="text-small font-semibold text-ink">
                      {t('teacher.newSessionName')}
                    </label>
                    <input
                      id="new-session-name"
                      type="text"
                      value={newClassName}
                      onChange={(e) => setNewClassName(e.target.value)}
                      placeholder={t('teacher.newSessionNamePlaceholder')}
                      maxLength={80}
                      required
                      className="min-h-11 rounded-card border border-catalog-line bg-surface px-3.5 py-2 text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-teal"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="new-session-code" className="text-small font-semibold text-ink">
                      {t('teacher.newSessionCode')}
                    </label>
                    <input
                      id="new-session-code"
                      type="text"
                      value={newClassCode}
                      onChange={(e) => setNewClassCode(e.target.value.toUpperCase())}
                      placeholder={t('teacher.newSessionCodePlaceholder')}
                      maxLength={12}
                      autoCapitalize="characters"
                      spellCheck={false}
                      className="min-h-11 rounded-card border border-catalog-line bg-surface px-3.5 py-2 uppercase text-ink placeholder:normal-case placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-teal"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <EduButton type="submit" size="sm" disabled={creatingBusy} className="flex-1">
                      {creatingBusy ? t('teacher.newSessionCreating') : t('teacher.newSessionCreate')}
                    </EduButton>
                    <EduButton
                      type="button"
                      variant="glass"
                      size="sm"
                      onClick={() => setCreatingOpen(false)}
                    >
                      {t('teacher.cancel')}
                    </EduButton>
                  </div>
                </form>
              )}
            </section>

            {!activeSession ? (
              <div className="edu-glass-card flex flex-col items-center gap-3 rounded-panel p-6 text-center">
                <Users size={32} className="text-hero-teal" aria-hidden="true" />
                <h2 className="font-display text-heading text-ink">{t('teacher.noSessionsTitle')}</h2>
                <p className="max-w-[34ch] text-small text-muted">{t('teacher.noSessionsDesc')}</p>
                <EduButton size="sm" icon={Plus} onClick={() => setCreatingOpen(true)}>
                  {t('teacher.newSession')}
                </EduButton>
              </div>
            ) : (
              <>
                {/* Tarjeta 1: Sesión Activa (PA 4255) — radio concéntrico 22px exterior / p-3 / 10px interior */}
                <section
                  aria-labelledby="active-session-heading"
                  className="edu-glass-card flex flex-col gap-3 p-3"
                >
                  <div className="flex items-start justify-between gap-2 px-1 pt-0.5">
                    <div className="min-w-0">
                      <p
                        id="active-session-heading"
                        className="text-caption font-bold uppercase tracking-wider text-hero-ink"
                      >
                        {t('teacher.activeSessionTitle')}
                      </p>
                      <h2 className="mt-0.5 font-display text-heading text-ink text-balance break-words">
                        {activeSession.name}
                      </h2>
                    </div>
                    <span className="inline-flex shrink-0 items-center rounded-full bg-hero-mist px-2.5 py-1 text-caption font-bold text-hero-ink">
                      {activeSession.status === 'active' ? t('teacher.statusActive') : t('teacher.statusArchived')}
                    </span>
                  </div>

                  {/* Código de clase copiable */}
                  <div className="edu-glass-inset flex items-center justify-between gap-2 px-3 py-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-caption font-bold uppercase tracking-wider text-hero-ink">
                        {t('teacher.classCodeLabel')}
                      </span>
                      <span className="font-mono text-body font-bold tracking-widest tabular-nums text-catalog-night">
                        {activeSession.code}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(activeSession.code)}
                      className="edu-btn-glass edu-pressable inline-flex min-h-11 items-center gap-1.5 rounded-full pl-3 pr-3.5 py-1.5 text-caption font-bold"
                    >
                      {copiedCode ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                      <span>{copiedCode ? t('teacher.codeCopied') : t('teacher.copyCode')}</span>
                    </button>
                  </div>

                  {/* Indicadores clave de la sesión */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="edu-glass-inset px-3 py-2.5 text-center">
                      <p className="font-display text-heading tabular-nums text-catalog-night">
                        {activeRoute ? activeRoute.stopsCount : 0}
                      </p>
                      <p className="text-caption text-hero-ink">{t('teacher.statStops')}</p>
                    </div>
                    <div className="edu-glass-inset px-3 py-2.5 text-center">
                      <p className="font-display text-heading tabular-nums text-catalog-night">
                        {activeSession.students}
                      </p>
                      <p className="text-caption text-hero-ink">{t('teacher.statStudents')}</p>
                    </div>
                    <div className="edu-glass-inset px-3 py-2.5 text-center">
                      <p className="font-display text-heading tabular-nums text-catalog-night">
                        {activeQuiz ? activeQuiz.questionCount : 0}
                      </p>
                      <p className="text-caption text-hero-ink">{t('teacher.statQuestions')}</p>
                    </div>
                  </div>

                  {/* Desplegable de gestión de alumnado */}
                  <div className="edu-hairline-t pt-2">
                    <button
                      type="button"
                      aria-expanded={studentsOpen}
                      onClick={() => {
                        setStudentsOpen((open) => {
                          if (!open) setStudentsLoading(true)
                          return !open
                        })
                      }}
                      className="flex min-h-11 w-full items-center justify-between px-1 text-small font-semibold text-hero-ink"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Users size={16} aria-hidden="true" />
                        <span>{studentsOpen ? t('teacher.studentsHide') : t('teacher.studentsManage')}</span>
                      </span>
                      {studentsOpen ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
                    </button>

                    {studentsOpen && (
                      <div className="edu-reveal mt-2 flex flex-col gap-3">
                        {studentsLoading ? (
                          <p className="px-1 text-small text-muted">{t('teacher.loading')}</p>
                        ) : students.length === 0 ? (
                          <p className="px-1 text-small text-muted">{t('teacher.studentsEmpty')}</p>
                        ) : (
                          <ul className="flex flex-col rounded-control border border-catalog-line/60 bg-surface">
                            {students.map((student, idx) => (
                              <li
                                key={student.id}
                                className={`flex items-center justify-between gap-2 px-3 py-2 ${idx > 0 ? 'edu-hairline-t' : ''}`}
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-small font-semibold text-ink">
                                    {student.firstName} {student.lastName}
                                  </p>
                                  <p className="truncate text-caption font-normal text-muted">{student.email}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveStudent(student.id)}
                                  aria-label={t('teacher.studentRemove', { name: `${student.firstName} ${student.lastName}` })}
                                  className="edu-pressable grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-catalog-soft hover:text-danger-strong"
                                >
                                  <Trash2 size={15} aria-hidden="true" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}

                        <form onSubmit={handleAddStudent} className="edu-glass-inset flex flex-col gap-2 p-3">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              aria-label={t('teacher.studentFirstName')}
                              placeholder={t('teacher.studentFirstName')}
                              value={firstName}
                              onChange={(e) => setFirstName(e.target.value)}
                              required
                              className="min-h-11 rounded-control border border-catalog-line bg-surface px-3 py-2 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                            />
                            <input
                              type="text"
                              aria-label={t('teacher.studentLastName')}
                              placeholder={t('teacher.studentLastName')}
                              value={lastName}
                              onChange={(e) => setLastName(e.target.value)}
                              required
                              className="min-h-11 rounded-control border border-catalog-line bg-surface px-3 py-2 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                            />
                          </div>
                          <input
                            type="email"
                            aria-label={t('teacher.studentEmail')}
                            placeholder={t('teacher.studentEmail')}
                            value={studentEmail}
                            onChange={(e) => setStudentEmail(e.target.value)}
                            required
                            className="min-h-11 rounded-control border border-catalog-line bg-surface px-3 py-2 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                          />
                          <EduButton type="submit" size="sm" variant="glass" icon={UserPlus} disabled={addingStudent}>
                            {addingStudent ? t('teacher.studentAdding') : t('teacher.studentAdd')}
                          </EduButton>
                        </form>
                      </div>
                    )}
                  </div>
                </section>

                {/* Tarjeta 2: Rutas y Paradas (PA 4255) */}
                <section
                  aria-labelledby="routes-section-heading"
                  className="edu-glass-card flex flex-col gap-3 p-3"
                >
                  <div className="flex items-center gap-2 px-1 pt-0.5">
                    <span className="grid size-8 place-items-center rounded-full bg-hero-mist text-hero-ink">
                      <RouteIcon size={16} aria-hidden="true" />
                    </span>
                    <h2 id="routes-section-heading" className="font-display text-heading text-ink text-balance">
                      {t('teacher.routesSection')}
                    </h2>
                  </div>

                  {activeRoute ? (
                    <div className="flex flex-col gap-3">
                      <div className="edu-glass-inset p-3.5">
                        <p className="font-display text-[18px] leading-snug font-semibold text-ink text-balance">
                          {activeRoute.name}
                        </p>
                        <p className="mt-1 text-small font-semibold tabular-nums text-hero-ink">
                          {formatDistance(activeRoute.distanceMeters, lang)} · {t('teacher.stopsCount', { count: activeRoute.stopsCount })} · {formatDuration(activeRoute.durationSeconds, lang)}
                        </p>
                        {activeSession.pedagogicalNotes && (
                          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-caption font-semibold text-catalog-night shadow-raised">
                            <BookOpen size={13} aria-hidden="true" className="shrink-0 text-hero-teal" />
                            <span>{activeSession.pedagogicalNotes}</span>
                          </p>
                        )}
                        {activeRoute.stops.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {activeRoute.stops.slice(0, 4).map((stop, idx) => (
                              <span
                                key={`${stop.kind}-${stop.id}-${idx}`}
                                className="inline-flex items-center gap-1 rounded-full bg-surface/90 px-2.5 py-0.5 text-caption font-medium text-ink-2 ring-1 ring-catalog-line/70"
                              >
                                <MapPin size={11} aria-hidden="true" className="text-hero-teal" />
                                <span className="max-w-[140px] truncate">{stop.name}</span>
                              </span>
                            ))}
                            {activeRoute.stops.length > 4 && (
                              <span className="inline-flex items-center rounded-full bg-surface/90 px-2 py-0.5 text-caption tabular-nums text-hero-ink ring-1 ring-catalog-line/70">
                                +{activeRoute.stops.length - 4}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <EduButton
                          variant={primaryStep === 'route' ? 'primary' : 'glass'}
                          size="sm"
                          to={`/profesor/rutas?clase=${encodeURIComponent(activeSession.code)}`}
                          className="flex-1"
                        >
                          {t('teacher.newRouteBtn')}
                        </EduButton>
                        <EduButton
                          variant="glass"
                          size="sm"
                          icon={Settings2}
                          to={`/profesor/rutas?clase=${encodeURIComponent(activeSession.code)}`}
                        >
                          {t('teacher.configureStopsBtn')}
                        </EduButton>
                      </div>

                      {!confirmRemoveRoute ? (
                        <div className="edu-hairline-t flex justify-end pt-2">
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveRoute(true)}
                            className="edu-pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-small font-semibold text-danger-strong hover:bg-surface"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>{t('teacher.removeRouteBtn')}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="edu-reveal flex flex-col gap-2.5 rounded-control border border-danger-strong/25 bg-surface p-3">
                          <p className="text-small text-ink text-pretty">{t('teacher.removeRouteConfirm')}</p>
                          <div className="flex items-center justify-between gap-2">
                            <EduButton
                              variant="glass"
                              size="sm"
                              onClick={() => setConfirmRemoveRoute(false)}
                            >
                              {t('teacher.cancel')}
                            </EduButton>
                            <button
                              type="button"
                              disabled={removingRoute}
                              onClick={() => void handleRemoveRoute()}
                              className="edu-pressable min-h-11 rounded-full bg-danger-strong px-4 py-2 text-small font-semibold text-on-accent"
                            >
                              {t('teacher.removeRouteBtn')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="edu-glass-inset flex flex-col gap-3 p-4">
                      <div>
                        <p className="text-body font-semibold text-ink">{t('teacher.noRouteTitle')}</p>
                        <p className="mt-0.5 max-w-[50ch] text-small text-muted text-pretty">{t('teacher.noRouteDesc')}</p>
                      </div>
                      <EduButton
                        variant={primaryStep === 'route' ? 'primary' : 'glass'}
                        size="sm"
                        block
                        to={`/profesor/rutas?clase=${encodeURIComponent(activeSession.code)}`}
                      >
                        {t('teacher.newRouteBtn')}
                      </EduButton>
                    </div>
                  )}
                </section>

                {/* Tarjeta 3: Test de la Sesión (PA 4256 y PA 4257) */}
                <section
                  aria-labelledby="quiz-section-heading"
                  className="edu-glass-card flex flex-col gap-3 p-3"
                >
                  <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
                    <div className="flex items-center gap-2">
                      <span className="grid size-8 place-items-center rounded-full bg-hero-mist text-hero-ink">
                        <ClipboardList size={16} aria-hidden="true" />
                      </span>
                      <h2 id="quiz-section-heading" className="font-display text-heading text-ink text-balance">
                        {t('teacher.quizSection')}
                      </h2>
                    </div>
                    {quizCountLabel && (
                      <span className="inline-flex shrink-0 items-center rounded-full bg-hero-mist px-2.5 py-0.5 text-caption font-bold tabular-nums text-hero-ink">
                        {quizCountLabel}
                      </span>
                    )}
                  </div>

                  {activeQuiz ? (
                    <div className="flex flex-col gap-3">
                      <div className="edu-glass-inset p-3.5">
                        <p className="font-display text-[17px] leading-snug font-semibold text-ink text-balance">
                          {activeQuiz.title}
                        </p>
                        <p className="mt-1 text-small tabular-nums text-ink-2">
                          {t('teacher.quizMinPass', { min: activeQuiz.minCorrectAnswers })} · {t('teacher.quizSubmissions', { done: activeQuiz.submissionsCount, total: activeSession.students })}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <EduButton
                          variant="glass"
                          size="sm"
                          icon={Edit3}
                          to={`/profesor/test?clase=${encodeURIComponent(activeSession.code)}`}
                        >
                          {t('teacher.editQuizBtn')}
                        </EduButton>
                        <EduButton
                          variant={primaryStep === 'results' ? 'primary' : 'glass'}
                          size="sm"
                          icon={BarChart3}
                          to={`/profesor/resultados?clase=${encodeURIComponent(activeSession.code)}`}
                        >
                          {t('teacher.viewResultsBtn')}
                        </EduButton>
                      </div>

                      <EduButton
                        variant="ghost"
                        size="sm"
                        block
                        to={`/profesor/test?clase=${encodeURIComponent(activeSession.code)}&nuevo=1`}
                      >
                        {t('teacher.createQuizBtn')}
                      </EduButton>
                    </div>
                  ) : (
                    <div className="edu-glass-inset flex flex-col gap-3 p-4">
                      <div>
                        <p className="text-body font-semibold text-ink">{t('teacher.noQuizTitle')}</p>
                        <p className="mt-0.5 max-w-[50ch] text-small text-muted text-pretty">{t('teacher.noQuizDesc')}</p>
                      </div>
                      <EduButton
                        variant={primaryStep === 'quiz' ? 'primary' : 'glass'}
                        size="sm"
                        block
                        to={`/profesor/test?clase=${encodeURIComponent(activeSession.code)}`}
                      >
                        {t('teacher.createQuizBtn')}
                      </EduButton>
                    </div>
                  )}
                </section>

                {/* Acceso directo al panel que ve el alumno */}
                <EduButton
                  variant="glass"
                  block
                  icon={Eye}
                  to={`/profesor/vista-alumno?clase=${encodeURIComponent(activeSession.code)}`}
                >
                  {t('teacher.previewStudent')}
                </EduButton>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
