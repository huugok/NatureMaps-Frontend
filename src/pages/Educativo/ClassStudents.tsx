import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { addStudent, addStudentsFromList, fetchClassStudents, removeStudent, updateClass } from '../../services/education'
import type { BulkResult } from '../../types/education'
import { formatNumber } from './constants'
import { useClassContext } from './classContext'
import { EduButton, EduCard, Field, INPUT_CLASS, Loading, Notice, SectionTitle } from './ui'
import { errorMessage, useLoad } from './useLoad'

/** Pestaña Alumnos: código de clase, alta individual o en bloque y lista con su estado. */
export function ClassStudents() {
  const { cls, setClass } = useClassContext()
  const students = useLoad(() => fetchClassStudents(cls.code), `alumnos:${cls.code}`)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [list, setList] = useState('')
  const [showList, setShowList] = useState(false)
  const [message, setMessage] = useState<{ tone: 'info' | 'error' | 'warn'; text: string } | null>(null)
  const [bulk, setBulk] = useState<BulkResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(cls.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setMessage({ tone: 'warn', text: `No se pudo copiar. El código es ${cls.code}.` })
    }
  }

  async function changeCode() {
    setBusy(true)
    setMessage(null)
    try {
      setClass(await updateClass(cls.code, { regenerateCode: true }))
      setMessage({ tone: 'info', text: 'Código nuevo. Avisa a tus alumnos: el anterior ya no sirve.' })
    } catch (error) {
      setMessage({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  async function submitStudent(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      await addStudent(cls.code, { firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim() })
      setFirstName('')
      setLastName('')
      setEmail('')
      students.reload()
    } catch (error) {
      setMessage({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  async function submitList() {
    setBusy(true)
    setMessage(null)
    setBulk(null)
    try {
      const result = await addStudentsFromList(cls.code, list)
      setBulk(result)
      if (result.skipped.length === 0) setList('')
      students.reload()
    } catch (error) {
      setMessage({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: number) {
    setMessage(null)
    try {
      await removeStudent(cls.code, id)
      students.reload()
    } catch (error) {
      setMessage({ tone: 'error', text: errorMessage(error) })
    }
  }

  const canAdd = firstName.trim() && lastName.trim() && email.trim() && !busy

  return (
    <>
      <EduCard className="px-4 py-4 text-center">
        <p className="text-caption font-normal text-edu-muted">Código de la clase</p>
        <p aria-label="Código de la clase" className="font-display text-[36px] leading-tight tracking-[0.14em] text-edu-green">{cls.code}</p>
        <div className="mt-2 flex justify-center gap-2">
          <EduButton variant="outline" className="h-10 px-4 text-small" onClick={copyCode}>{copied ? '¡Copiado!' : 'Copiar'}</EduButton>
          <EduButton variant="outline" className="h-10 px-4 text-small" onClick={changeCode} disabled={busy}>Cambiar código</EduButton>
        </div>
        <p className="mt-2 text-caption font-normal text-edu-muted">Tus alumnos entran con este código y su correo.</p>
      </EduCard>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <SectionTitle>Añadir alumno</SectionTitle>
      <form onSubmit={submitStudent} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2.5">
          <Field id="alumno-nombre" label="Nombre"><input id="alumno-nombre" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="off" className={INPUT_CLASS} /></Field>
          <Field id="alumno-apellidos" label="Apellidos"><input id="alumno-apellidos" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="off" className={INPUT_CLASS} /></Field>
        </div>
        <Field id="alumno-correo" label="Correo">
          <input id="alumno-correo" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" inputMode="email" placeholder="alumno@colegio.es" className={INPUT_CLASS} />
        </Field>
        <EduButton type="submit" block disabled={!canAdd}>Añadir alumno</EduButton>
      </form>

      <EduButton variant="dashed" block onClick={() => setShowList((value) => !value)} aria-expanded={showList}>
        Pegar una lista de alumnos
      </EduButton>
      {showList && (
        <div className="flex flex-col gap-2.5">
          <label htmlFor="lista-alumnos" className="text-small font-semibold">Un alumno por línea: nombre, apellidos, correo</label>
          <textarea
            id="lista-alumnos"
            value={list}
            onChange={(e) => setList(e.target.value)}
            rows={6}
            placeholder={'Lucía, García Pérez, lucia@colegio.es\nMartín, Soler Ruiz, martin@colegio.es'}
            className="w-full rounded-2xl border-[1.5px] border-edu-leaf bg-surface p-3.5 text-body text-edu-ink placeholder:text-muted-2 focus-visible:outline-2 focus-visible:outline-edu-green"
          />
          <EduButton onClick={submitList} disabled={busy || list.trim() === ''}>Añadir la lista</EduButton>
        </div>
      )}
      {bulk && (
        <Notice tone={bulk.skipped.length ? 'warn' : 'info'}>
          Añadidos: {bulk.added.length}.{bulk.skipped.length > 0 && ` No se pudieron añadir ${bulk.skipped.length}: ${bulk.skipped.map((item) => `«${item.line}» (${item.reason})`).join('; ')}.`}
        </Notice>
      )}

      <SectionTitle aside={students.data ? `${students.data.length} ${students.data.length === 1 ? 'alumno' : 'alumnos'}` : undefined}>Alumnos</SectionTitle>
      {students.loading && <Loading />}
      {students.error && <Notice tone="error">{students.error}</Notice>}
      {students.data?.length === 0 && <Notice>Todavía no hay alumnos. Añade el primero arriba.</Notice>}
      <ul className="flex flex-col gap-2">
        {students.data?.map((student) => (
          <li key={student.id}>
            <EduCard className="flex items-center gap-3 px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-small font-semibold">{student.firstName} {student.lastName}</p>
                <p className="truncate text-caption font-normal text-edu-muted">{student.email}</p>
              </div>
              {student.finished ? (
                <span className="rounded-full bg-edu-mint px-2.5 py-0.5 text-caption font-semibold text-edu-deep">Test hecho · {formatNumber(student.grade)}</span>
              ) : (
                <span className="rounded-full bg-edu-amber px-2.5 py-0.5 text-caption font-semibold text-edu-amber-ink">Pendiente</span>
              )}
              <button
                type="button"
                aria-label={`Quitar a ${student.firstName} ${student.lastName}`}
                onClick={() => remove(student.id)}
                className="grid size-9 place-items-center rounded-full text-edu-rose-ink focus-visible:outline-2 focus-visible:outline-edu-green"
              >
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </EduCard>
          </li>
        ))}
      </ul>
    </>
  )
}
