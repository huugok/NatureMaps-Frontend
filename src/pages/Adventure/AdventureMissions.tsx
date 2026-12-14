import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { formText } from './names'
import { claimMission, runAdventureTest } from '../../services/adventure'
import { AuthError } from '../../services/auth'
import type { Mission, MissionPeriod } from '../../services/adventure'
import { AdventureError, AdventureShell, AdventureLoading } from './AdventureShell'
import { useAdventureState } from './adventureState'
import { useAdventureFeedback } from './useAdventureFeedback'
import { MissionRow } from './MissionRow'
import { useClaimFx } from './useClaimFx'

const PERIODS: MissionPeriod[] = ['diaria', 'semanal', 'aventurero']

/** Misiones (pantalla 6): diarias, semanales y de aventurero, con su XP para recoger. */
export function AdventureMissions() {
  const { t, lang } = useApp()
  const { state, setState, error, reload } = useAdventureState()
  const [period, setPeriod] = useState<MissionPeriod>('diaria')
  const [message, setMessage] = useState<string | null>(null)
  const { justClaimed, celebrateClaim } = useClaimFx()
  const { update, overlays } = useAdventureFeedback({ state, setState, ready: Boolean(state?.profile?.guideSeen) })

  if (error === 401) return <Navigate to="/bienvenida" replace />
  if (state && !state.profile) return <Navigate to="/aventura/datos" replace />

  // Caza simulada (solo con el backend local): el mismo camino que una foto de la cámara.
  const simulate = async () => {
    setMessage(null)
    try {
      update((await runAdventureTest('caza')).state)
    } catch (e) {
      setMessage(e instanceof AuthError && e.status === 409 ? e.message : t('adv.test.error'))
    }
  }

  const claim = async (mission: Mission) => {
    setMessage(null)
    try {
      update(await claimMission(mission.id))
      celebrateClaim(mission.id)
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
            {p === 'aventurero' ? formText('aventurero', lang, state?.profile?.titleForm ?? 'neutro') : t(`adv.missions.${p}`)}
          </button>
        ))}
      </div>
      {overlays}
      {message && <p role="alert" className="rounded-control bg-white/90 px-4 py-2 font-bold text-danger">{message}</p>}
      {error !== null && <AdventureError onRetry={reload} />}
      {!state && error === null && <AdventureLoading rows={4} />}
      {state && (
        <ul role="tabpanel" className="flex flex-col gap-3">
          {state.missions.filter((m) => m.period === period).map((mission) => (
            <li key={mission.id} className="adv-glass rounded-card p-4">
              <MissionRow mission={mission} justClaimed={justClaimed === mission.id} onClaim={(m) => void claim(m)} onSimulate={state.testTools ? () => void simulate() : undefined} />
            </li>
          ))}
        </ul>
      )}
    </AdventureShell>
  )
}
