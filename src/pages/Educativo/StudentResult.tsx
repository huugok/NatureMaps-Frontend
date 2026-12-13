import { useId } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { fetchStudentTest } from '../../services/education'
import { formatNumber } from './constants'
import { EduButton, EduCard, EduScreen, Loading, Notice, SectionTitle } from './ui'
import { useLoad } from './useLoad'

function duration(seconds: number | null): string | null {
  if (seconds === null) return null
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return minutes > 0 ? `${minutes} min ${rest} s` : `${rest} s`
}

/** Aros de colores para la nota: de menos a más aciertos. */
function Ring({ correct, total }: { correct: number; total: number }) {
  const gradientId = useId()
  const radius = 54
  const length = 2 * Math.PI * radius
  const ratio = total === 0 ? 0 : correct / total
  return (
    <div className="relative mx-auto size-[168px]" role="img" aria-label={`${correct} aciertos de ${total}`}>
      <svg viewBox="0 0 128 128" className="size-full -rotate-90">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1F7A4D" />
            <stop offset="45%" stopColor="#4CB782" />
            <stop offset="75%" stopColor="#C5DC4A" />
            <stop offset="100%" stopColor="#F4B942" />
          </linearGradient>
        </defs>
        <circle cx="64" cy="64" r={radius} fill="none" stroke="#CDE5D6" strokeWidth="12" />
        <circle cx="64" cy="64" r={radius} fill="none" stroke={`url(#${gradientId})`} strokeWidth="12" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - ratio)} />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="font-display text-[44px] leading-none text-edu-green">{correct}/{total}</span>
        <span className="text-caption font-normal text-edu-muted">aciertos</span>
      </div>
    </div>
  )
}

/** Resultado del alumno: su nota y las preguntas que conviene repasar. */
export function StudentResult() {
  const navigate = useNavigate()
  const test = useLoad(fetchStudentTest, 'alumno-resultado')

  if (test.loading) return <EduScreen title="Tu resultado" chip="TEST FINAL"><Loading /></EduScreen>
  if (test.error || !test.data) {
    return (
      <EduScreen title="Tu resultado" chip="TEST FINAL" close="/alumno/listo">
        <Notice tone="error">{test.error ?? 'No se pudo cargar tu resultado.'}</Notice>
        <EduButton variant="outline" onClick={test.reload}>Reintentar</EduButton>
      </EduScreen>
    )
  }
  const result = test.data.result
  if (!result) return <Navigate to="/alumno/listo" replace />
  const wrong = result.review.filter((item) => !item.correct)
  const time = duration(result.durationSeconds)

  return (
    <EduScreen title="Tu resultado" subtitle={test.data.className} chip="TEST FINAL" back="/alumno/listo">
      <EduCard className="flex flex-col items-center gap-3 px-4 py-6 text-center">
        <Ring correct={result.correct} total={result.total} />
        <p className="font-display text-[34px] leading-none">Nota {formatNumber(result.grade)}</p>
        {time && <p className="text-small text-edu-muted">Has tardado {time}</p>}
      </EduCard>

      {wrong.length === 0 ? (
        <Notice>¡Todo correcto! No tienes nada que repasar.</Notice>
      ) : (
        <>
          <SectionTitle>Para repasar</SectionTitle>
          <ul className="flex flex-col gap-2.5">
            {wrong.map((item) => (
              <li key={item.id} className="rounded-panel bg-edu-amber px-4 py-3.5 text-edu-amber-ink">
                <p className="text-small font-bold">{item.prompt}</p>
                <p className="mt-1 text-small">
                  Respuesta correcta: <b>{item.options[item.correctIndex]}</b>
                </p>
                {item.explanation && <p className="mt-1 text-caption font-normal">{item.explanation}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      <EduButton block className="mt-auto" onClick={() => navigate('/alumno/listo')}>Volver</EduButton>
    </EduScreen>
  )
}
