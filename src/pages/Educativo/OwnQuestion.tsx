import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { createQuestion } from '../../services/education'
import type { NewQuestion, QuestionType } from '../../types/education'
import { cn } from '../../utils/cn'
import { useClassContext } from './classContext'
import { EduButton, EduCard, EduScreen, Field, INPUT_CLASS, Notice, Segmented } from './ui'
import { errorMessage } from './useLoad'

const LETTERS = ['A', 'B', 'C', 'D']

/** Pregunta propia del profesor: verdadero/falso u opción múltiple (2–4 opciones). */
export function OwnQuestion() {
  const { cls } = useClassContext()
  const navigate = useNavigate()
  const back = `/profesor/clases/${cls.code}/test`
  const [type, setType] = useState<QuestionType>('multiple')
  const [prompt, setPrompt] = useState('')
  const [options, setOptions] = useState(['', '', '', ''])
  const [correctIndex, setCorrectIndex] = useState(0)
  const [truth, setTruth] = useState(true)
  const [explanation, setExplanation] = useState('')
  const [saveToBank, setSaveToBank] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const filled = options.map((text) => text.trim())
  const validMultiple = filled.filter(Boolean).length >= 2 && filled[correctIndex] !== ''
  const canSave = prompt.trim().length > 0 && (type === 'true_false' || validMultiple) && !saving

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    setError(null)
    // Se quitan las opciones vacías y se recalcula la posición de la correcta.
    const kept = filled.map((text, index) => ({ text, index })).filter((item) => item.text !== '')
    const body: NewQuestion = {
      type,
      prompt: prompt.trim(),
      explanation: explanation.trim() || undefined,
      saveToBank,
      ...(type === 'true_false'
        ? { correct: truth }
        : { options: kept.map((item) => item.text), correctIndex: kept.findIndex((item) => item.index === correctIndex) }),
    }
    try {
      await createQuestion(cls.code, body)
      navigate(back, { replace: true })
    } catch (failure) {
      setError(errorMessage(failure))
      setSaving(false)
    }
  }

  return (
    <EduScreen title="Pregunta propia" subtitle={cls.name} close={back}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Segmented
          label="Tipo de pregunta"
          value={type}
          onChange={setType}
          options={[{ value: 'multiple', label: 'Opción múltiple' }, { value: 'true_false', label: 'Verdadero / Falso' }]}
        />

        <Field id="pregunta-enunciado" label="Enunciado">
          <textarea
            id="pregunta-enunciado"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            maxLength={300}
            placeholder="¿Qué parte de la planta absorbe el agua?"
            className="w-full rounded-2xl border-[1.5px] border-edu-leaf bg-surface p-3.5 text-body text-edu-ink placeholder:text-muted-2 focus-visible:outline-2 focus-visible:outline-edu-green"
          />
        </Field>

        {type === 'multiple' ? (
          <fieldset>
            <legend className="mb-2 text-small font-semibold">Opciones (marca la correcta)</legend>
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="Opción correcta">
              {options.map((text, index) => (
                <div key={LETTERS[index]} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={correctIndex === index}
                    aria-label={`Marcar la opción ${LETTERS[index]} como correcta`}
                    onClick={() => setCorrectIndex(index)}
                    className={cn('grid size-9 shrink-0 place-items-center rounded-full border-2 border-edu-green text-small font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-edu-green', correctIndex === index ? 'bg-edu-green text-white' : 'bg-surface text-edu-green')}
                  >
                    {LETTERS[index]}
                  </button>
                  <input
                    aria-label={`Opción ${LETTERS[index]}`}
                    value={text}
                    onChange={(e) => setOptions((current) => current.map((value, i) => (i === index ? e.target.value : value)))}
                    maxLength={120}
                    placeholder={index < 2 ? 'Obligatoria' : 'Opcional'}
                    className={INPUT_CLASS}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        ) : (
          <fieldset>
            <legend className="mb-2 text-small font-semibold">¿La afirmación es verdadera?</legend>
            <Segmented label="Respuesta correcta" tone="soft" value={truth ? 'v' : 'f'} onChange={(value) => setTruth(value === 'v')} options={[{ value: 'v', label: 'Verdadero' }, { value: 'f', label: 'Falso' }]} />
          </fieldset>
        )}

        <Field id="pregunta-explicacion" label="Explicación (opcional)">
          <textarea
            id="pregunta-explicacion"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="Se mostrará al alumno cuando se corrija."
            className="w-full rounded-2xl border-[1.5px] border-edu-leaf bg-surface p-3.5 text-body text-edu-ink placeholder:text-muted-2 focus-visible:outline-2 focus-visible:outline-edu-green"
          />
        </Field>

        <EduCard className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-small font-semibold">Guardar en mi banco de preguntas</span>
          <button
            type="button"
            role="switch"
            aria-checked={saveToBank}
            aria-label="Guardar en mi banco de preguntas"
            onClick={() => setSaveToBank((value) => !value)}
            className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-edu-green', saveToBank ? 'bg-edu-green' : 'bg-edu-track')}
          >
            <span aria-hidden="true" className={cn('absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform', saveToBank && 'translate-x-5')} />
          </button>
        </EduCard>

        {error && <Notice tone="error">{error}</Notice>}
        <EduButton type="submit" block className="h-[52px] text-[16px]" disabled={!canSave}>{saving ? 'Guardando…' : 'Añadir al test'}</EduButton>
      </form>
    </EduScreen>
  )
}
