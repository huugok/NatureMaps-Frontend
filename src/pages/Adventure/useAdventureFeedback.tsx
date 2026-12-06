import { useCallback, useEffect, useRef, useState } from 'react'
import type { AdventureState } from '../../services/adventure'
import { AchievementCelebration } from './AchievementCelebration'
import { celebrationsBetween } from './adventureState'
import type { Celebration } from './adventureState'
import { CelebrationToast } from './Celebrations'
import { NudgePopup } from './NudgePopup'
import { canNudge, markNudged, pickNudge } from './nudges'
import type { Nudge, NearbyNudge } from './nudges'

/**
 * Lo que el juego le dice a la jugadora después de cada cambio:
 * - un logro nuevo abre la pantalla de celebración (con el nivel y los premios ganados a la vez);
 * - subir de nivel o ganar un premio sin logro sale como aviso arriba;
 * - al entrar al modo y tras cada acción, un pop-up la anima a seguir (con pausa entre avisos).
 */
export function useAdventureFeedback({ state, setState, ready, nearby = null }: {
  state: AdventureState | null
  setState: (s: AdventureState) => void
  /** Falso mientras la guía de la primera vez está abierta. */
  ready: boolean
  nearby?: NearbyNudge | null
}) {
  const current = useRef<AdventureState | null>(state)
  useEffect(() => { current.current = state }, [state])
  const [celebration, setCelebration] = useState<Celebration[]>([])
  const [toast, setToast] = useState<Celebration[]>([])
  const [nudge, setNudge] = useState<Nudge | null>(null)
  const [wantNudge, setWantNudge] = useState(false)

  const update = useCallback((next: AdventureState) => {
    const won = celebrationsBetween(current.current, next)
    if (won.some((c) => c.kind === 'achievement')) setCelebration(won)
    else if (won.length > 0) setToast(won)
    current.current = next
    setState(next)
    setWantNudge(true)
  }, [setState])

  /** Pide un pop-up de ánimo; sale cuando no hay nada más en pantalla y ha pasado la pausa. */
  const requestNudge = useCallback(() => setWantNudge(true), [])

  useEffect(() => {
    if (!wantNudge || !ready || celebration.length > 0 || nudge || !state?.profile) return
    // Se decide fuera del render; el estado se actualiza en el siguiente tick.
    const timer = window.setTimeout(() => {
      setWantNudge(false)
      if (!canNudge()) return
      const next = pickNudge(state, nearby)
      markNudged(next.id)
      setNudge(next)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [wantNudge, ready, celebration, nudge, state, nearby])

  const closeCelebration = useCallback(() => setCelebration([]), [])
  const closeToast = useCallback(() => setToast([]), [])
  const closeNudge = useCallback(() => setNudge(null), [])
  const form = state?.profile?.titleForm ?? 'neutro'

  const overlays = (
    <>
      <div className="pointer-events-none fixed inset-x-4 top-4 z-[1280]">
        <CelebrationToast items={toast} form={form} onDone={closeToast} />
      </div>
      {ready && celebration.length > 0 && <AchievementCelebration items={celebration} form={form} onClose={closeCelebration} />}
      {nudge && celebration.length === 0 && <NudgePopup nudge={nudge} form={form} onClose={closeNudge} />}
    </>
  )

  return { update, requestNudge, overlays }
}
