import { useNavigate } from 'react-router-dom'
import { fetchStudentTest } from '../../services/education'
import { AuthButton } from '../Auth/AuthControls'
import { formatNumber } from './constants'
import { useLoad } from './useLoad'

/** Bloque de la pantalla de bienvenida del alumno: estado de su test final y botón para hacerlo. */
export function StudentTestEntry() {
  const navigate = useNavigate()
  const test = useLoad(fetchStudentTest, 'alumno-test')
  const box = 'rounded-panel border border-white/25 bg-white/10 px-5 py-4 text-[17px] font-bold shadow-[inset_0_4px_4px_rgb(255_255_255/0.1)]'

  if (test.loading) return <p role="status" className={box}>Cargando tu test…</p>
  if (test.error || !test.data) {
    return (
      <div className="flex flex-col gap-3">
        <p role="alert" className={box}>{test.error ?? 'No se pudo cargar tu test.'}</p>
        <AuthButton variant="glass" onClick={test.reload}>Reintentar</AuthButton>
      </div>
    )
  }
  const { data } = test
  if (data.result) {
    return (
      <div className="flex flex-col gap-3">
        <p className={box}>Ya has hecho el test final. Tu nota: {formatNumber(data.result.grade)}</p>
        <AuthButton onClick={() => navigate('/alumno/resultado')}>Ver mi resultado</AuthButton>
      </div>
    )
  }
  if (!data.published) return <p className={box}>Tu profesor todavía no ha publicado el test final. Vuelve más tarde.</p>
  return (
    <div className="flex flex-col gap-3">
      <p className={box}>
        Test final de la ruta{data.routeName ? ` «${data.routeName}»` : ''}: {data.questions.length} {data.questions.length === 1 ? 'pregunta' : 'preguntas'}.
      </p>
      <AuthButton onClick={() => navigate('/alumno/test')}>Empezar el test</AuthButton>
    </div>
  )
}
