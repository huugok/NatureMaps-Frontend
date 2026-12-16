import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { createClass, EducationError } from '../../services/education'
import { fetchRouteList, type RouteSummary } from '../../services/routes'
import type { Course } from '../../types/education'
import { cn } from '../../utils/cn'
import { COURSE_GROUPS, generateCode, LEVEL_LABEL, levelForCourse } from './constants'
import { EDU_CARD, EduButton, EduScreen, Field, INPUT_CLASS, Loading, Notice, Segmented } from './ui'
import { errorMessage, useLoad } from './useLoad'

const THEME_LABEL: Record<RouteSummary['theme'], string> = { botanica: 'botánica', cultural: 'cultural', mixta: 'botánica y cultural', sponsor: 'patrocinada' }

function routeMeta(route: RouteSummary): string {
  const km = (route.distanceMeters / 1000).toFixed(1).replace('.', ',')
  return `${route.stopsCount} paradas · ${km} km · ${THEME_LABEL[route.theme]}`
}

/** Crear clase: nombre, curso (fija el nivel del test), ruta del catálogo y código. */
export function CreateClass() {
  const navigate = useNavigate()
  const routes = useLoad(() => fetchRouteList(), 'rutas')
  const [name, setName] = useState('')
  const [course, setCourse] = useState<Course | null>(null)
  const [routeId, setRouteId] = useState<number | null>(null)
  const [codeMode, setCodeMode] = useState<'auto' | 'manual'>('auto')
  const [autoCode, setAutoCode] = useState(generateCode)
  const [manualCode, setManualCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const normalizedManual = manualCode.replace(/[\s-]/g, '').toUpperCase()
  const manualValid = /^[A-Z0-9]{4,12}$/.test(normalizedManual)
  const canSubmit = name.trim().length > 0 && course !== null && (codeMode === 'auto' || manualValid) && !saving

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit || course === null) return
    setSaving(true)
    setError(null)
    let code = codeMode === 'auto' ? autoCode : normalizedManual
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          const created = await createClass({ name: name.trim(), course, routeId, code })
          navigate(`/profesor/clases/${created.code}/alumnos`, { replace: true })
          return
        } catch (failure) {
          // Código automático repetido: se prueba con otro. El escrito a mano se avisa.
          if (codeMode === 'auto' && failure instanceof EducationError && failure.status === 409 && attempt < 3) {
            code = generateCode()
            setAutoCode(code)
            continue
          }
          throw failure
        }
      }
    } catch (failure) {
      setError(errorMessage(failure))
      setSaving(false)
    }
  }

  return (
    <EduScreen title="Crear clase" close="/profesor">
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field id="clase-nombre" label="Nombre de la clase">
          <input id="clase-nombre" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="4º Primaria B · Ciencias Naturales" className={INPUT_CLASS} />
        </Field>

        <fieldset>
          <legend className="mb-2 text-small font-semibold">Curso</legend>
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="Curso">
            {COURSE_GROUPS.map((group) => (
              <div key={group.name} className="flex flex-wrap items-center gap-1">
                <span className="w-[76px] text-caption font-normal text-edu-muted">{group.name}</span>
                {group.courses.map((item) => {
                  const selected = course === item.value
                  return (
                    <button
                      key={item.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={item.value}
                      onClick={() => setCourse(item.value)}
                      className={cn(
                        'rounded-full border border-edu-leaf px-3 py-1.5 text-small font-semibold focus-visible:outline-2 focus-visible:outline-edu-green',
                        selected ? 'bg-edu-green text-white' : 'bg-surface text-edu-deep',
                      )}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
          {course && (
            <p className="mt-2 rounded-2xl bg-edu-soft px-3.5 py-3 text-small leading-[19px] text-edu-deep">
              Nivel del test: <b>{LEVEL_LABEL[levelForCourse(course)]}</b>. Las preguntas se adaptan al curso (podrás cambiarlas al configurar el test).
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-small font-semibold">Ruta de la clase</legend>
          {routes.loading && <Loading text="Cargando rutas…" />}
          {routes.error && <Notice tone="warn">No se pudieron cargar las rutas. Puedes crear la clase sin ruta y elegirla después.</Notice>}
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="Ruta de la clase">
            {routes.data?.map((route) => {
              const selected = routeId === route.id
              return (
                <button
                  key={route.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setRouteId(selected ? null : route.id)}
                  className={cn(EDU_CARD, 'flex items-center gap-3 rounded-[18px] px-3.5 py-3 text-left focus-visible:outline-2 focus-visible:outline-edu-green', selected && 'border-2 border-edu-green')}
                >
                  <span aria-hidden="true" className={cn('size-5 shrink-0 rounded-full border-2 border-edu-green', selected ? 'bg-edu-leaf' : 'bg-surface')} />
                  <span>
                    <span className="block font-display text-[18px] leading-tight">{route.name}</span>
                    <span className="block text-caption font-normal text-edu-muted">{routeMeta(route)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-small font-semibold">Código de clase</legend>
          <Segmented
            label="Cómo se crea el código"
            value={codeMode}
            onChange={setCodeMode}
            options={[{ value: 'auto', label: 'Automático' }, { value: 'manual', label: 'Lo escribo yo' }]}
          />
          <div className="mt-2.5 rounded-[18px] border border-dashed border-edu-leaf p-3.5 text-center">
            {codeMode === 'auto' ? (
              <>
                <p aria-label="Código de clase" className="font-display text-[34px] tracking-[0.14em] text-edu-green">{autoCode}</p>
                <button type="button" onClick={() => setAutoCode(generateCode())} className="mt-1 text-caption font-bold text-edu-green underline">Generar otro</button>
              </>
            ) : (
              <input
                aria-label="Código de clase"
                value={manualCode}
                onChange={(event) => setManualCode(event.target.value.toUpperCase())}
                maxLength={14}
                placeholder="VLC4B26"
                autoCapitalize="characters"
                className="w-full bg-transparent text-center font-display text-[34px] tracking-[0.14em] text-edu-green placeholder:text-edu-track focus-visible:outline-none"
              />
            )}
            <p className="mt-0.5 text-caption font-normal text-edu-muted">4–12 letras o números, sin repetir. Lo comparten con sus alumnos.</p>
          </div>
        </fieldset>

        {error && <Notice tone="error">{error}</Notice>}
        <EduButton type="submit" block className="h-[52px] text-[16px]" disabled={!canSubmit}>
          {saving ? 'Creando…' : 'Crear clase y añadir alumnos'}
        </EduButton>
      </form>
    </EduScreen>
  )
}
