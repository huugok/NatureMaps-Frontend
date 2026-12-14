import { Check, Minus, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import {
  fetchClassQuiz,
  fetchTeacherSession,
  readSelectedClassCode,
  saveClassQuiz,
  type ClassSessionSummary,
  type QuizQuestion,
  type QuizQuestionType,
} from '../../services/education'
import { EduButton, TeacherHeader } from './TeacherChrome'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

function createEmptyQuestion(index: number, type: QuizQuestionType = 'multiple_choice', trueLabel = 'Verdadero', falseLabel = 'Falso'): QuizQuestion {
  return {
    id: `q-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    prompt: '',
    options: type === 'true_false' ? [trueLabel, falseLabel] : ['', '', ''],
    correctOptionIndex: 0,
  }
}

/**
 * Creación y edición de Cuestionarios / Tests Finales (PA 4256 + Mockup 1.6.D.2).
 * Estética turquesa + liquid glass y layout en flujo normal (sin tapar botones bajo el teclado).
 */
export function TeacherQuizEditorPage() {
  const { t } = useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const classCode = searchParams.get('clase') ?? readSelectedClassCode() ?? ''
  const isNewMode = searchParams.get('nuevo') === '1'

  const [session, setSession] = useState<ClassSessionSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [isEditingExisting, setIsEditingExisting] = useState(false)

  const [title, setTitle] = useState('')
  const [minCorrectAnswers, setMinCorrectAnswers] = useState(1)
  const [questions, setQuestions] = useState<QuizQuestion[]>(() => [createEmptyQuestion(1)])
  const [validationError, setValidationError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!classCode) {
      navigate('/profesor', { replace: true })
      return
    }
    const controller = new AbortController()
    Promise.all([
      fetchTeacherSession(classCode, controller.signal),
      isNewMode ? Promise.resolve(null) : fetchClassQuiz(classCode, controller.signal),
    ])
      .then(([sessionData, quizData]) => {
        if (controller.signal.aborted) return
        setSession(sessionData)
        if (quizData && quizData.questions.length > 0) {
          setIsEditingExisting(true)
          setTitle(quizData.title)
          setMinCorrectAnswers(quizData.minCorrectAnswers)
          setQuestions(quizData.questions)
        } else {
          setIsEditingExisting(false)
          setTitle('')
          setMinCorrectAnswers(1)
          setQuestions([createEmptyQuestion(1)])
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setValidationError(t('teacher.loadError'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [classCode, isNewMode, navigate, t])

  const clampedMin = Math.min(Math.max(1, minCorrectAnswers), Math.max(1, questions.length))

  function updateQuestion(index: number, updater: (q: QuizQuestion) => QuizQuestion) {
    setQuestions((current) => current.map((q, i) => (i === index ? updater(q) : q)))
    if (validationError) setValidationError(null)
  }

  function changeQuestionType(index: number, nextType: QuizQuestionType) {
    updateQuestion(index, (q) => {
      if (q.type === nextType) return q
      if (nextType === 'true_false') {
        return {
          ...q,
          type: 'true_false',
          options: [t('teacher.quizEditor.trueLabel'), t('teacher.quizEditor.falseLabel')],
          correctOptionIndex: 0,
        }
      }
      return {
        ...q,
        type: 'multiple_choice',
        options: ['', '', ''],
        correctOptionIndex: 0,
      }
    })
  }

  function addQuestion() {
    setQuestions((current) => [...current, createEmptyQuestion(current.length + 1)])
  }

  function suggestQuestionFromRoute() {
    const stops = session?.activeRoute?.stops ?? []
    if (stops.length === 0) return
    const stopIndex = questions.length % stops.length
    const target = stops[stopIndex]!
    const distractors = stops
      .filter((s) => s.name !== target.name)
      .slice(0, 3)
      .map((s) => s.name)
    while (distractors.length < 2) {
      distractors.push(distractors.length === 0 ? 'Pinus halepensis' : 'Olea europaea')
    }
    const suggested: QuizQuestion = {
      id: `q-sug-${Date.now()}`,
      type: 'multiple_choice',
      prompt: `¿Qué especie observaste en la parada ${stopIndex + 1} de ${session?.activeRoute?.name ?? 'la ruta'}?`,
      options: [target.name, ...distractors],
      correctOptionIndex: 0,
    }
    setQuestions((current) => {
      const onlyBlank = current.length === 1 && current[0]!.prompt.trim().length === 0 && current[0]!.options.every((o) => o.trim().length === 0)
      return onlyBlank ? [suggested] : [...current, suggested]
    })
  }

  function removeQuestion(index: number) {
    if (questions.length <= 1) return
    setQuestions((current) => {
      const next = current.filter((_, i) => i !== index)
      if (minCorrectAnswers > next.length) setMinCorrectAnswers(next.length)
      return next
    })
  }

  function updateOption(qIndex: number, optIndex: number, value: string) {
    updateQuestion(qIndex, (q) => ({
      ...q,
      options: q.options.map((opt, idx) => (idx === optIndex ? value : opt)),
    }))
  }

  function addOption(qIndex: number) {
    updateQuestion(qIndex, (q) => (
      q.options.length >= 4 ? q : { ...q, options: [...q.options, ''] }
    ))
  }

  function removeOption(qIndex: number, optIndex: number) {
    updateQuestion(qIndex, (q) => {
      if (q.options.length <= 2) return q
      const nextOptions = q.options.filter((_, idx) => idx !== optIndex)
      const nextCorrect = q.correctOptionIndex >= nextOptions.length
        ? nextOptions.length - 1
        : q.correctOptionIndex > optIndex
          ? q.correctOptionIndex - 1
          : q.correctOptionIndex
      return { ...q, options: nextOptions, correctOptionIndex: Math.max(0, nextCorrect) }
    })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!session) return

    const trimmedTitle = title.trim()
    if (trimmedTitle.length === 0) {
      setValidationError(t('teacher.quizEditor.errorTitle'))
      return
    }

    const sanitized: QuizQuestion[] = []
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i]!
      const prompt = q.prompt.trim()
      if (prompt.length === 0) {
        setValidationError(t('teacher.quizEditor.errorPrompt', { index: i + 1 }))
        return
      }
      const trimmedOptions = q.options.map((opt) => opt.trim())
      if (trimmedOptions.length < 2 || trimmedOptions.some((opt) => opt.length === 0)) {
        setValidationError(t('teacher.quizEditor.errorOptions', { index: i + 1 }))
        return
      }
      sanitized.push({
        ...q,
        prompt,
        options: trimmedOptions,
        correctOptionIndex: Math.min(q.correctOptionIndex, trimmedOptions.length - 1),
      })
    }

    setValidationError(null)
    setSaving(true)
    try {
      await saveClassQuiz(session.code, {
        title: trimmedTitle,
        minCorrectAnswers: clampedMin,
        questions: sanitized,
        replace: isNewMode,
      })
      navigate(`/profesor?clase=${encodeURIComponent(session.code)}`, { replace: true })
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : t('auth.error.generic'))
    } finally {
      setSaving(false)
    }
  }

  const subtitle = session
    ? `${session.activeRoute ? `${t('teacher.results.routeLabel', { name: session.activeRoute.name })} · ` : ''}${session.name}`
    : undefined

  return (
    <div className="edu-surface flex min-h-full flex-col">
      <TeacherHeader
        title={isEditingExisting ? t('teacher.quizEditor.titleEdit') : t('teacher.quizEditor.titleCreate')}
        subtitle={subtitle}
        backTo={classCode ? `/profesor?clase=${encodeURIComponent(classCode)}` : '/profesor'}
      />

      {loading ? (
        <p role="status" className="px-4 py-10 text-center text-small text-muted">
          {t('teacher.loading')}
        </p>
      ) : (
        <form
          noValidate
          onSubmit={handleSubmit}
          className="-mt-4 relative z-10 flex flex-1 flex-col gap-4 px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))]"
        >
          {/* Título y mínimo de aciertos */}
          <section className="edu-glass-card flex flex-col gap-3 p-3">
            <div className="flex flex-col gap-1.5 px-1 pt-0.5">
              <label htmlFor="quiz-title" className="text-small font-bold text-ink">
                {t('teacher.quizEditor.quizTitleLabel')}
              </label>
              <input
                id="quiz-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  if (validationError) setValidationError(null)
                }}
                placeholder={t('teacher.quizEditor.quizTitlePlaceholder')}
                maxLength={160}
                required
                className="min-h-11 w-full rounded-control border border-catalog-line bg-surface px-3.5 py-2 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
              />
            </div>

            <div className="edu-glass-inset flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p id="min-pass-label" className="text-small font-bold text-ink">
                  {t('teacher.quizEditor.minPassLabel')}
                </p>
                <p className="text-caption font-normal tabular-nums text-hero-ink">
                  {t('teacher.quizEditor.minPassHint', { total: questions.length })}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2" role="group" aria-labelledby="min-pass-label">
                <button
                  type="button"
                  onClick={() => setMinCorrectAnswers(Math.max(1, clampedMin - 1))}
                  disabled={clampedMin <= 1}
                  aria-label="-"
                  className="edu-btn-glass edu-pressable grid size-11 place-items-center rounded-full disabled:opacity-40"
                >
                  <Minus size={16} aria-hidden="true" />
                </button>
                <span
                  data-testid="min-correct-value"
                  className="min-w-8 text-center font-display text-heading tabular-nums text-catalog-night"
                >
                  {clampedMin}
                </span>
                <button
                  type="button"
                  onClick={() => setMinCorrectAnswers(Math.min(questions.length, clampedMin + 1))}
                  disabled={clampedMin >= questions.length}
                  aria-label="+"
                  className="edu-btn-glass edu-pressable grid size-11 place-items-center rounded-full disabled:opacity-40"
                >
                  <Plus size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* Cabecera de preguntas */}
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-caption font-bold uppercase tracking-wider tabular-nums text-hero-ink">
              {t('teacher.quizEditor.questionsHeader', { count: questions.length })}
            </h2>
            {session?.activeRoute && session.activeRoute.stops.length > 0 && (
              <button
                type="button"
                onClick={suggestQuestionFromRoute}
                className="edu-btn-glass edu-pressable inline-flex min-h-11 items-center gap-1.5 rounded-full pl-3.5 pr-4 py-1.5 text-caption font-bold"
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>{t('teacher.quizEditor.suggestFromRoute')}</span>
              </button>
            )}
          </div>

          {/* Lista de tarjetas de preguntas */}
          <div className="flex flex-col gap-3.5">
            {questions.map((question, qIndex) => {
              const promptId = `question-prompt-${qIndex}`
              return (
                <fieldset
                  key={question.id}
                  className="edu-glass-card flex flex-col gap-3 p-3"
                >
                  <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
                    <legend className="text-small font-bold tabular-nums text-hero-ink">
                      {t('teacher.quizEditor.questionLabel', { index: qIndex + 1 })}
                    </legend>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => changeQuestionType(qIndex, 'multiple_choice')}
                        aria-pressed={question.type === 'multiple_choice'}
                        className={`edu-pressable min-h-9 rounded-full px-3 py-1 text-caption font-bold ${
                          question.type === 'multiple_choice'
                            ? 'bg-hero-teal text-on-accent shadow-raised'
                            : 'bg-catalog-soft text-hero-ink'
                        }`}
                      >
                        {t('teacher.quizEditor.typeMultiple')}
                      </button>
                      <button
                        type="button"
                        onClick={() => changeQuestionType(qIndex, 'true_false')}
                        aria-pressed={question.type === 'true_false'}
                        className={`edu-pressable min-h-9 rounded-full px-3 py-1 text-caption font-bold ${
                          question.type === 'true_false'
                            ? 'bg-hero-teal text-on-accent shadow-raised'
                            : 'bg-catalog-soft text-hero-ink'
                        }`}
                      >
                        {t('teacher.quizEditor.typeTrueFalse')}
                      </button>
                      {questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeQuestion(qIndex)}
                          aria-label={t('teacher.quizEditor.removeQuestion', { index: qIndex + 1 })}
                          className="edu-pressable grid size-11 place-items-center rounded-full text-muted hover:bg-catalog-soft hover:text-danger-strong"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 px-1">
                    <label htmlFor={promptId} className="text-caption font-bold text-ink-2">
                      {t('teacher.quizEditor.promptLabel')}
                    </label>
                    <textarea
                      id={promptId}
                      rows={2}
                      value={question.prompt}
                      onChange={(e) => updateQuestion(qIndex, (q) => ({ ...q, prompt: e.target.value }))}
                      placeholder={t('teacher.quizEditor.promptPlaceholder')}
                      maxLength={400}
                      className="w-full resize-y rounded-control border border-catalog-line bg-surface px-3.5 py-2.5 leading-snug text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <p className="px-1 text-caption font-bold text-ink-2">
                      {t('teacher.quizEditor.optionsLabel')}
                    </p>
                    {question.options.map((opt, optIndex) => {
                      const letter = LETTERS[optIndex] ?? String(optIndex + 1)
                      const isCorrect = question.correctOptionIndex === optIndex
                      const optInputId = `question-${qIndex}-opt-${optIndex}`
                      return (
                        <div
                          key={optIndex}
                          className={`flex items-center gap-2 rounded-control border px-2 py-1.5 ${
                            isCorrect
                              ? 'border-hero-teal bg-hero-mist/60'
                              : 'border-catalog-line/60 bg-surface'
                          }`}
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={isCorrect}
                            aria-label={t('teacher.quizEditor.markCorrect', { letter })}
                            onClick={() => updateQuestion(qIndex, (q) => ({ ...q, correctOptionIndex: optIndex }))}
                            className={`edu-pressable grid size-11 shrink-0 place-items-center rounded-full text-caption font-bold ${
                              isCorrect
                                ? 'edu-btn-primary'
                                : 'border border-catalog-line bg-catalog-soft/60 text-hero-ink'
                            }`}
                          >
                            {isCorrect ? <Check size={15} aria-hidden="true" /> : letter}
                          </button>

                          <input
                            id={optInputId}
                            type="text"
                            aria-label={t('teacher.quizEditor.optionPlaceholder', { letter })}
                            placeholder={t('teacher.quizEditor.optionPlaceholder', { letter })}
                            value={opt}
                            readOnly={question.type === 'true_false'}
                            onChange={(e) => updateOption(qIndex, optIndex, e.target.value)}
                            maxLength={200}
                            className="min-h-11 min-w-0 flex-1 rounded-control bg-transparent px-1.5 text-ink placeholder:text-muted focus-visible:outline-none"
                          />

                          {isCorrect && (
                            <span className="shrink-0 rounded-full bg-hero-teal px-2.5 py-0.5 text-[11px] font-bold text-on-accent">
                              {t('teacher.quizEditor.correctBadge')}
                            </span>
                          )}

                          {question.type === 'multiple_choice' && question.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() => removeOption(qIndex, optIndex)}
                              aria-label={`${t('common.close')} ${letter}`}
                              className="edu-pressable grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-danger-strong"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      )
                    })}

                    {question.type === 'multiple_choice' && question.options.length < 4 && (
                      <button
                        type="button"
                        onClick={() => addOption(qIndex)}
                        className="edu-pressable mt-0.5 min-h-11 self-start rounded-full px-3.5 py-2 text-small font-semibold text-hero-ink hover:bg-catalog-soft"
                      >
                        {t('teacher.quizEditor.addOption')}
                      </button>
                    )}
                  </div>
                </fieldset>
              )
            })}
          </div>

          <EduButton type="button" variant="glass" block onClick={addQuestion}>
            {t('teacher.quizEditor.addQuestion')}
          </EduButton>

          {validationError && (
            <p
              role="alert"
              className="rounded-panel border border-danger-strong/25 bg-surface px-4 py-3 text-small font-semibold text-danger-strong shadow-raised"
            >
              {validationError}
            </p>
          )}

          <div className="pt-2">
            <EduButton type="submit" block disabled={saving}>
              {saving
                ? t('teacher.quizEditor.saving')
                : `${t('teacher.quizEditor.submit')} (${questions.length})`}
            </EduButton>
          </div>
        </form>
      )}
    </div>
  )
}
