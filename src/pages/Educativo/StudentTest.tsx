import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { checkAnswer, fetchStudentTest, submitTest } from '../../services/education'
import type { AnswerCheck } from '../../types/education'
import { cn } from '../../utils/cn'
import { QUESTION_TYPE_LABEL } from './constants'
import { EduButton, EduCard, EduScreen, Loading, Notice } from './ui'
import { errorMessage, useLoad } from './useLoad'

/** Test final del alumno: una pregunta por pantalla, con corrección al momento. */
export function StudentTest() {
  const navigate = useNavigate()
  const test = useLoad(fetchStudentTest, 'alumno-test')
  const [startedAt] = useState(() => Date.now())
  const [index, setIndex] = useState(0)
  const [choices, setChoices] = useState<Record<number, number>>({})
  const [checks, setChecks] = useState<Record<number, AnswerCheck>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (test.loading) return <EduScreen title="Test final" chip="TEST FINAL"><Loading /></EduScreen>
  if (test.error || !test.data) {
    return (
      <EduScreen title="Test final" chip="TEST FINAL" close="/alumno/listo">
        <Notice tone="error">{test.error ?? 'No se pudo cargar el test.'}</Notice>
        <EduButton variant="outline" onClick={test.reload}>Reintentar</EduButton>
      </EduScreen>
    )
  }
  const { questions, result, published } = test.data
  if (result) return <Navigate to="/alumno/resultado" replace />
  if (!published || questions.length === 0) return <Navigate to="/alumno/listo" replace />

  const question = questions[index]
  if (!question) return null
  const check = checks[question.id]
  const chosen = choices[question.id]
  const last = index === questions.length - 1
  const answered = questions.filter((item) => checks[item.id]).length

  async function choose(option: number) {
    if (!question || check || busy) return
    setBusy(true)
    setError(null)
    try {
      const outcome = await checkAnswer(question.id, option)
      setChoices((current) => ({ ...current, [question.id]: option }))
      setChecks((current) => ({ ...current, [question.id]: outcome }))
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function finish() {
    setBusy(true)
    setError(null)
    try {
      const answers = questions.map((item) => ({ questionId: item.id, choice: choices[item.id] ?? -1 }))
      await submitTest(answers, Math.round((Date.now() - startedAt) / 1000))
      navigate('/alumno/resultado', { replace: true })
    } catch (failure) {
      setError(errorMessage(failure))
      setBusy(false)
    }
  }

  return (
    <EduScreen title={`Pregunta ${index + 1} de ${questions.length}`} subtitle={test.data.className} chip="TEST FINAL" close="/alumno/listo">
      <div
        role="progressbar"
        aria-label="Progreso del test"
        aria-valuemin={0}
        aria-valuemax={questions.length}
        aria-valuenow={answered}
        className="-mt-6 h-2.5 rounded-full bg-edu-track"
      >
        <div className="h-2.5 rounded-full bg-edu-leaf transition-all" style={{ width: `${(answered / questions.length) * 100}%` }} />
      </div>

      <EduCard className="px-4 py-[18px]">
        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold tracking-[0.05em]', question.type === 'true_false' ? 'bg-edu-rose text-edu-rose-ink' : 'bg-edu-mint text-edu-deep')}>
          {QUESTION_TYPE_LABEL[question.type]}
        </span>
        <h2 className="mt-2.5 font-display text-[24px] leading-tight font-light">{question.prompt}</h2>
      </EduCard>

      <ul className={cn('gap-2.5', question.type === 'true_false' ? 'grid grid-cols-2' : 'flex flex-col')}>
        {question.options.map((text, option) => {
          const isRight = check?.correctIndex === option
          const isWrongPick = check !== undefined && chosen === option && !check.correct
          return (
            <li key={`${question.id}-${option}`}>
              <button
                type="button"
                disabled={check !== undefined || busy}
                aria-pressed={chosen === option}
                onClick={() => choose(option)}
                className={cn(
                  'flex min-h-14 w-full items-center justify-between gap-2 rounded-[18px] border-[1.5px] px-4 py-3 text-left text-body font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-edu-green',
                  question.type === 'true_false' && 'justify-center text-center',
                  !check && 'border-edu-line bg-surface text-edu-ink shadow-edu active:scale-[0.98]',
                  isRight && 'border-edu-green bg-edu-mint text-edu-deep',
                  isWrongPick && 'border-edu-rose-ink bg-edu-rose text-edu-rose-ink',
                  check && !isRight && !isWrongPick && 'border-edu-line bg-surface text-edu-muted opacity-70',
                )}
              >
                <span>{text}</span>
                {isRight && <Check size={20} aria-label="Correcta" />}
                {isWrongPick && <X size={20} aria-label="Incorrecta" />}
              </button>
            </li>
          )
        })}
      </ul>

      {check && (
        <Notice tone={check.correct ? 'info' : 'warn'}>
          <b>{check.correct ? '¡Correcto!' : 'No es esa.'}</b>
          {check.explanation ? ` ${check.explanation}` : ''}
        </Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}

      <div className="mt-auto flex gap-3">
        <EduButton variant="outline" className="flex-1" disabled={index === 0 || busy} onClick={() => setIndex((value) => value - 1)}>Atrás</EduButton>
        {last ? (
          <EduButton className="flex-1" disabled={busy || answered < questions.length} onClick={finish}>{busy ? 'Enviando…' : 'Terminar'}</EduButton>
        ) : (
          <EduButton className="flex-1" disabled={busy || !check} onClick={() => setIndex((value) => value + 1)}>Siguiente</EduButton>
        )}
      </div>
    </EduScreen>
  )
}
