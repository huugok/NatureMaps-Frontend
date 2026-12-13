import { fetchClassResults } from '../../services/education'
import { BAND_COLORS, formatNumber } from './constants'
import { useClassContext } from './classContext'
import { EduButton, EduCard, Kpi, Loading, Notice, SectionTitle } from './ui'
import { useLoad } from './useLoad'

/** Pestaña Resultados: KPIs, distribución de notas y acierto por pregunta. */
export function ClassResults() {
  const { cls } = useClassContext()
  const results = useLoad(() => fetchClassResults(cls.code), `resultados:${cls.code}`)

  if (results.loading) return <Loading />
  if (results.error) {
    return (
      <>
        <Notice tone="error">{results.error}</Notice>
        <EduButton variant="outline" onClick={results.reload}>Reintentar</EduButton>
      </>
    )
  }
  const data = results.data
  if (!data) return null
  if (data.finished === 0) {
    return <Notice>Todavía nadie ha hecho el test. Cuando lo publiques y tus alumnos lo terminen, aquí verás sus notas.</Notice>
  }
  const maxCount = Math.max(1, ...data.distribution.map((band) => band.count))
  const toReview = data.perQuestion.filter((question) => question.needsReview)

  return (
    <>
      <section aria-label="Resumen" className="grid grid-cols-3 gap-2.5">
        <Kpi value={formatNumber(data.average)} label="nota media" />
        <Kpi value={data.accuracy === null ? '—' : `${data.accuracy}%`} label="aciertos" />
        <Kpi value={`${data.finished}/${data.students}`} label="han hecho el test" />
      </section>
      {data.averageMinutes !== null && (
        <p className="text-small text-edu-muted">Tiempo medio: {data.averageMinutes} min</p>
      )}

      <EduCard className="px-4 py-[18px]">
        <h2 className="font-display text-[22px] leading-tight font-light">Distribución de notas</h2>
        <p className="mt-0.5 mb-3 text-caption font-normal text-edu-muted">Alumnos por nota</p>
        <ul className="flex h-36 items-end gap-1.5">
          {data.distribution.map((band, index) => (
            <li key={band.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-caption font-semibold">{band.count}</span>
              <span
                role="img"
                aria-label={`Nota ${band.label}: ${band.count} alumnos`}
                className="w-full rounded-t-lg"
                style={{ height: `${Math.max(4, (band.count / maxCount) * 100)}%`, background: BAND_COLORS[index], opacity: band.count === 0 ? 0.25 : 1 }}
              />
              <span className="text-[11px] text-edu-muted">{band.label}</span>
            </li>
          ))}
        </ul>
      </EduCard>

      <SectionTitle aside="% de aciertos">Acierto por pregunta</SectionTitle>
      <ul className="flex flex-col gap-2.5">
        {data.perQuestion.map((question) => (
          <li key={question.questionId}>
            <EduCard className="px-3.5 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-small font-semibold">{question.prompt}</p>
                <span className="shrink-0 text-small font-bold text-edu-green">{question.accuracy}%</span>
              </div>
              <div role="progressbar" aria-label="Acierto" aria-valuemin={0} aria-valuemax={100} aria-valuenow={question.accuracy} className="mt-2 h-2 rounded-full bg-edu-track">
                <div className="h-2 rounded-full" style={{ width: `${question.accuracy}%`, background: question.needsReview ? '#F0A04B' : '#4CB782' }} />
              </div>
              {question.needsReview && (
                <p className="mt-2 inline-block rounded-full bg-edu-amber px-2.5 py-0.5 text-caption font-semibold text-edu-amber-ink">Repasar en clase</p>
              )}
            </EduCard>
          </li>
        ))}
      </ul>
      {toReview.length > 0 && (
        <Notice tone="warn">
          {toReview.length === 1 ? 'Una pregunta la ha acertado menos de la mitad de la clase' : `${toReview.length} preguntas las ha acertado menos de la mitad de la clase`}: te conviene repasarlas.
        </Notice>
      )}
      <Notice>Solo tú ves estos resultados. Los alumnos ven únicamente su propia nota.</Notice>
    </>
  )
}
