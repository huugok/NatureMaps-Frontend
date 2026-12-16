import { Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { fetchClasses } from '../../services/education'
import type { ClassContext } from './classContext'
import type { ClassSummary } from '../../types/education'
import { EduButton, EduScreen, Loading, Notice, Segmented } from './ui'
import { useLoad } from './useLoad'

type Tab = 'resultados' | 'alumnos' | 'test'
const TABS: { value: Tab; label: string }[] = [
  { value: 'resultados', label: 'Resultados' },
  { value: 'alumnos', label: 'Alumnos' },
  { value: 'test', label: 'Test' },
]

/** Cabecera de una clase con las pestañas Resultados | Alumnos | Test. */
export function ClassLayout() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const classes = useLoad(fetchClasses, `clases:${code}`)
  const cls = classes.data?.find((item) => item.code === code)
  const tab = (TABS.find((item) => pathname.endsWith(`/${item.value}`) || pathname.includes(`/${item.value}/`))?.value ?? 'resultados') as Tab
  const onQuestionScreen = pathname.includes('/test/pregunta')

  const setClass = (next: ClassSummary) => {
    if (classes.data) classes.setData(classes.data.map((item) => (item.code === code ? next : item)))
    if (next.code !== code) navigate(`/profesor/clases/${next.code}/${tab}`, { replace: true })
  }

  if (onQuestionScreen && cls) return <Outlet context={{ cls, setClass } satisfies ClassContext} />

  const subtitle = cls ? [cls.course, cls.routeName ? `Ruta: ${cls.routeName}` : null].filter(Boolean).join(' · ') : undefined
  return (
    <EduScreen title={cls?.name ?? 'Clase'} subtitle={subtitle} back="/profesor">
      {classes.loading && <Loading />}
      {classes.error && (
        <>
          <Notice tone="error">{classes.error}</Notice>
          <EduButton variant="outline" onClick={classes.reload}>Reintentar</EduButton>
        </>
      )}
      {classes.data && !cls && <Notice tone="error">No se encontró esa clase.</Notice>}
      {cls && (
        <>
          <div className="-mt-6">
            <Segmented label="Secciones de la clase" value={tab} options={TABS} onChange={(next) => navigate(`/profesor/clases/${code}/${next}`, { replace: true })} />
          </div>
          <Outlet context={{ cls, setClass } satisfies ClassContext} />
        </>
      )}
    </EduScreen>
  )
}
