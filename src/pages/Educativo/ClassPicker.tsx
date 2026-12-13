import { Link } from 'react-router-dom'
import { fetchClasses } from '../../services/education'
import { EDU_CARD, EduButton, EduScreen, Loading, Notice } from './ui'
import { useLoad } from './useLoad'

/** «Resultados» y «Tests» de la barra inferior: eligen una clase y abren su pestaña. */
export function ClassPicker({ tab }: { tab: 'resultados' | 'test' }) {
  const classes = useLoad(fetchClasses, 'clases')
  const title = tab === 'resultados' ? 'Resultados' : 'Tests'
  return (
    <EduScreen title={title} subtitle="Elige una clase">
      {classes.loading && <Loading />}
      {classes.error && (
        <>
          <Notice tone="error">{classes.error}</Notice>
          <EduButton variant="outline" onClick={classes.reload}>Reintentar</EduButton>
        </>
      )}
      {classes.data?.length === 0 && <Notice>Todavía no tienes clases. Crea la primera desde la pestaña Clases.</Notice>}
      <ul className="flex flex-col gap-2.5">
        {classes.data?.map((item) => (
          <li key={item.code}>
            <Link to={`/profesor/clases/${item.code}/${tab}`} className={`${EDU_CARD} block rounded-[20px] px-4 py-3.5 focus-visible:outline-2 focus-visible:outline-edu-green`}>
              <span className="font-display text-[20px]">{item.name}</span>
              <span className="mt-1 block text-small font-normal text-edu-muted">{item.course ?? 'Sin curso'} · {item.students} alumnos</span>
            </Link>
          </li>
        ))}
      </ul>
    </EduScreen>
  )
}
