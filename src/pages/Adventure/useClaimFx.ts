import { useCallback, useEffect, useRef, useState } from 'react'
import { playRewardSound } from './music'

/** Duración del estallido de una misión recién recogida (ver ClaimBurst en MissionRow). */
export const CLAIM_FX_MS = 1600

/** Misión recién recogida (para el estallido de luz) y el sonido de recompensa. */
export function useClaimFx() {
  const [justClaimed, setJustClaimed] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const celebrateClaim = useCallback((id: string) => {
    playRewardSound()
    setJustClaimed(id)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setJustClaimed(null), CLAIM_FX_MS)
  }, [])
  return { justClaimed, celebrateClaim }
}
