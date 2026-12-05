import { useCallback, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { claimMission } from '../../services/adventure'
import type { Mission, MissionPeriod } from '../../services/adventure'
import { AdventureError, AdventureShell } from './AdventureShell'
import { celebrationsBetween, useAdventureState } from './adventureState'
import type { Celebration } from './adventureState'
import { CelebrationToast } from './Celebrations'
import { MissionRow } from './MissionRow'

const PERIODS: MissionPeriod[] = ['diaria', 'semanal', 'aventurero']

/** Misiones (pantalla 6): diarias, semanales y de aventurero, con su XP para recoger. */
export function AdventureMissions() {
  const { t } = useApp()
  const { state, setState, error, reload } = useAdventureState()
  const [period, setPeriod] = useState<MissionPeriod>('diaria')
  const [message, setMessage] = useState<string | null>(null)
  const [toast, setToast] = useState<Celebration[]>([])
  const clearToast = useCallback(() => setToast([]), [])

  if (error === 401) return <Navigate to="/bienvenida" replace />
  if (state && !state.profile) return <Navigate to="/aventura/datos" replace />

  const claim = async (mission: Mission) => {
    setMessage(null)
    try {
      const next = await claimMission(mission.id)
      setToast(celebrationsBetween(state, next))
      setState(next)
    } catch {
      setMessage(t('adv.missions.error'))
    }
  }

  return (
    <AdventureShell title={t('adv.missions.title')} back="/aventura/juego" background={state?.profile?.applied.background}>
      <div role="tablist" aria-label={t('adv.missions.title')} className="grid grid-cols-3 gap-2">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={period === p}
            onClick={() => setPeriod(p)}
            className={`min-h-11 rounded-full text-small font-bold transition ${period === p ? 'bg-[#29A5AA] text-white' : 'bg-[#E6F6F3] text-[#0B4F52]'}`}
          >
            {t(`adv.missions.${p}`)}
          </button>
        ))}
      </div>
      <div className="pointer-events-none fixed inset-x-4 top-4 z-[1280]">
        <CelebrationToast items={toast} form={state?.profile?.titleForm ?? 'neutro'} onDone={clearToast} />
      </div>
      {message && <p role="alert" className="rounded-control bg-white/90 px-4 py-2 font-bold text-danger">{message}</p>}
      {error !== null && <AdventureError onRetry={reload} />}
      {state && (
        <ul role="tabpanel" className="flex flex-col gap-3">
          {state.missions.filter((m) => m.period === period).map((mission) => (
            <li key={mission.id} className="adv-glass rounded-card p-4">
              <MissionRow mission={mission} onClaim={(m) => void claim(m)} />
            </li>
          ))}
        </ul>
      )}
    </AdventureShell>
  )
}
