import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchTestConfig, saveTest } from '../../services/education'
import type { Level, TestConfig } from '../../types/education'
import { cn } from '../../utils/cn'
import { LEVEL_LABEL, QUESTION_TYPE_LABEL } from './constants'
import { useClassContext } from './classContext'
import { EduButton, EduCard, Loading, Notice, SectionTitle } from './ui'
import { errorMessage, useLoad } from './useLoad'

const LEVELS: Level[] = ['basico', 'medio', 'avanzado']

/** Pestaña Test: nivel, preguntas (predefinidas y propias) y publicación. */
export function ClassTest() {
  const { cls } = useClassContext()
  const [level, setLevel] = useState<Level | undefined>(undefined)
  const config = useLoad(() => fetchTestConfig(cls.code, level), `test:${cls.code}:${level ?? 'curso'}:${cls.course ?? ''}`)

  if (config.loading) return <Loading />
  if (config.error) {
    return (
      <>
        <Notice tone="error">{config.error}</Notice>
        <EduButton variant="outline" onClick={config.reload}>Reintentar</EduButton>
      </>
    )
  }
  if (!config.data) return null
  return <TestEditor key={`${config.data.level}:${config.data.questions.length}`} code={cls.code} config={config.data} onLevel={setLevel} onSaved={config.setData} />
}

function TestEditor({ code, config, onLevel, onSaved }: { code: string; config: TestConfig; onLevel: (level: Level) => void; onSaved: (config: TestConfig) => void }) {
  const navigate = useNavigate()
  const [chosen, setChosen] = useState<number[]>(() => config.questions.filter((q) => q.selected).sort((a, b) => (a.position ?? 99) - (b.position ?? 99)).map((q) => q.id))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const level = config.level
  const total = chosen.length

  const toggle = (id: number) => setChosen((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))

  async function publish() {
    setSaving(true)
    setMessage(null)
    try {
      // El orden es el de la lista en pantalla, no el de selección.
      const ordered = config.questions.filter((q) => chosen.includes(q.id)).map((q) => q.id)
      const saved = await saveTest(code, ordered, true, level ?? undefined)
      onSaved(saved)
      setMessage({ tone: 'info', text: config.published ? 'Test actualizado.' : 'Test publicado. Tus alumnos ya pueden hacerlo.' })
    } catch (error) {
      setMessage({ tone: 'error', text: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {config.published && <p className="w-fit rounded-full bg-edu-mint px-3 py-1 text-caption font-bold text-edu-deep">TEST PUBLICADO</p>}

      <EduCard className="px-4 py-3.5">
        <p className="text-small leading-[19px]">
          Preguntas de nivel <b>{level ? LEVEL_LABEL[level] : '—'}</b>
          {config.course ? <> para {config.course}</> : null}. Elige las que quieras o añade las tuyas.
        </p>
        <div role="radiogroup" aria-label="Nivel de las preguntas" className="mt-2.5 flex gap-1.5">
          {LEVELS.map((item) => (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={level === item}
              onClick={() => onLevel(item)}
              className={cn(
                'rounded-full border border-edu-leaf px-3 py-1.5 text-caption font-semibold focus-visible:outline-2 focus-visible:outline-edu-green',
                level === item ? 'bg-edu-green text-white' : 'bg-surface text-edu-deep',
              )}
            >
              {LEVEL_LABEL[item]}{item === config.suggestedLevel ? ' · sugerido' : ''}
            </button>
          ))}
        </div>
      </EduCard>

      <SectionTitle aside={`${total} elegidas`}>Preguntas</SectionTitle>
      {config.questions.length === 0 && <Notice>No hay preguntas de este nivel. Añade las tuyas.</Notice>}
      <ul className="flex flex-col gap-2.5">
        {config.questions.map((question) => {
          const on = chosen.includes(question.id)
          return (
            <li key={question.id}>
              <EduCard className={cn('flex items-start gap-3 px-3.5 py-3', on && 'border-2 border-edu-green')}>
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap gap-1.5">
                    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold tracking-[0.05em]', question.type === 'true_false' ? 'bg-edu-rose text-edu-rose-ink' : 'bg-edu-mint text-edu-deep')}>
                      {QUESTION_TYPE_LABEL[question.type]}
                    </span>
                    {question.own && <span className="rounded-full bg-edu-lilac px-2 py-0.5 text-[10px] font-bold tracking-[0.05em] text-edu-lilac-ink">PROPIA</span>}
                  </div>
                  <p className="text-small font-semibold">{question.prompt}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`Incluir: ${question.prompt}`}
                  onClick={() => toggle(question.id)}
                  className={cn('relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-edu-green', on ? 'bg-edu-green' : 'bg-edu-track')}
                >
                  <span aria-hidden="true" className={cn('absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
                </button>
              </EduCard>
            </li>
          )
        })}
      </ul>

      <EduButton variant="dashed" block onClick={() => navigate(`/profesor/clases/${code}/test/pregunta`)}>
        <Plus size={18} aria-hidden="true" />Añadir pregunta propia
      </EduButton>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <div className="sticky bottom-0 -mx-4 bg-surface px-4 pt-3.5 pb-5 shadow-[0_-6px_16px_rgb(31_122_77/0.2)]">
        <EduButton block className="h-[52px] text-[16px]" onClick={publish} disabled={saving || total === 0}>
          {saving ? 'Guardando…' : `${config.published ? 'Actualizar test' : 'Publicar test'} (${total} ${total === 1 ? 'pregunta' : 'preguntas'})`}
        </EduButton>
      </div>
    </>
  )
}
