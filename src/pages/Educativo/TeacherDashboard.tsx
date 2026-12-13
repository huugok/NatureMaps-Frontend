import { Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { fetchClasses, fetchDashboard } from '../../services/education'
import type { ClassSummary, Dashboard } from '../../types/education'
import { formatNumber } from './constants'
import { EDU_CARD, EduButton, EduCard, EduScreen, Kpi, Loading, Notice, SectionTitle } from './ui'
import { useLoad } from './useLoad'

/** Panel del profesor: KPIs, nota media por clase (el gráfico del test final) y sus clases. */
export function TeacherDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const panel = useLoad<{ dashboard: Dashboard; classes: ClassSummary[] }>(
    async () => {
      const [dashboard, classes] = await Promise.all([fetchDashboard(), fetchClasses()])
      return { dashboard, classes }
    },
    'panel',
  )
  const firstName = user?.name.split(' ')[0] ?? ''

  return (
    <EduScreen title={firstName ? `Hola, ${firstName}` : 'Hola'} subtitle="Así van los tests de tus clases">
      {panel.loading && <Loading />}
      {panel.error && (
        <>
          <Notice tone="error">{panel.error}</Notice>
          <EduButton variant="outline" onClick={panel.reload}>Reintentar</EduButton>
        </>
      )}
      {panel.data && <PanelContent dashboard={panel.data.dashboard} classes={panel.data.classes} onCreate={() => navigate('/profesor/clases/nueva')} />}
    </EduScreen>
  )
}

function PanelContent({ dashboard, classes, onCreate }: { dashboard: Dashboard; classes: ClassSummary[]; onCreate: () => void }) {
  if (dashboard.classes === 0) {
    return (
      <EduCard className="flex flex-col items-center gap-3 px-5 py-8 text-center">
        <h2 className="font-display text-[22px] font-light">Crea tu primera clase</h2>
        <p className="text-small text-edu-muted">Elige el curso y una ruta, da de alta a tus alumnos y prepara su test final.</p>
        <EduButton onClick={onCreate}><Plus size={18} aria-hidden="true" />Crear clase</EduButton>
      </EduCard>
    )
  }
  const maxAverage = 10
  return (
    <>
      <section aria-label="Resumen" className="-mt-8 grid grid-cols-3 gap-2.5">
        <Kpi value={String(dashboard.classes)} label={dashboard.classes === 1 ? 'clase' : 'clases'} />
        <Kpi value={String(dashboard.students)} label="alumnos" />
        <Kpi value={formatNumber(dashboard.average)} label="nota media" />
      </section>

      <EduCard className="px-4 py-[18px]">
        <h2 className="font-display text-[22px] leading-tight font-light">Resultados de los tests</h2>
        <p className="mt-0.5 mb-3.5 text-caption font-normal text-edu-muted">Nota media por clase, sobre 10</p>
        <ul className="flex flex-col gap-3.5">
          {dashboard.perClass.map((row) => (
            <li key={row.code}>
              <div className="flex justify-between text-[13px] font-semibold">
                <span>{row.name}</span>
                <span className="text-edu-green">{formatNumber(row.average)}</span>
              </div>
              <div
                role="progressbar"
                aria-label={`Nota media de ${row.name}`}
                aria-valuemin={0}
                aria-valuemax={maxAverage}
                aria-valuenow={row.average ?? 0}
                className="mt-1.5 h-2.5 rounded-full bg-edu-track"
              >
                <div className="h-2.5 rounded-full bg-edu-leaf" style={{ width: `${((row.average ?? 0) / maxAverage) * 100}%` }} />
              </div>
              <p className="mt-1 text-[11px] text-edu-muted">{row.finished} de {row.students} alumnos han hecho el test</p>
            </li>
          ))}
        </ul>
        <p className="pt-3 text-caption font-normal text-edu-muted">
          {dashboard.finished} de {dashboard.students} alumnos han terminado el test final
        </p>
      </EduCard>

      <div className="flex items-center justify-between">
        <SectionTitle>Mis clases</SectionTitle>
        <EduButton className="h-10 px-4 text-small" onClick={onCreate}>+ Crear clase</EduButton>
      </div>
      <ul className="flex flex-col gap-2.5">
        {classes.map((item) => (
          <li key={item.code}>
            <Link
              to={`/profesor/clases/${item.code}/resultados`}
              className={`${EDU_CARD} block rounded-[20px] px-4 py-3.5 focus-visible:outline-2 focus-visible:outline-edu-green`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-display text-[20px]">{item.name}</span>
                <span className="rounded-full bg-edu-mint px-2.5 py-0.5 text-caption font-semibold text-edu-deep">{item.code}</span>
              </span>
              <span className="mt-1 block text-small font-normal text-edu-muted">
                {item.routeName ? `Ruta: ${item.routeName}` : 'Sin ruta'} · {item.students} {item.students === 1 ? 'alumno' : 'alumnos'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
