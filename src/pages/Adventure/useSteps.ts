import { useCallback, useEffect, useRef, useState } from 'react'
import { detectStep, initialStepState } from './virtualRoute'
import type { StepState } from './virtualRoute'

type MotionCtor = typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

/**
 * Cuenta los pasos con el acelerómetro del móvil (para la ruta virtual). En iPhone hace falta un permiso
 * pedido con un toque (`request`). Sin sensor (ordenador) no cuenta nada: queda el botón «Dar un paso».
 */
export function useSteps(enabled: boolean, onStep: () => void) {
  const ctor = typeof window !== 'undefined' ? (window.DeviceMotionEvent as MotionCtor | undefined) : undefined
  const needsPermission = typeof ctor?.requestPermission === 'function'
  const [granted, setGranted] = useState(!needsPermission)
  const state = useRef<StepState>(initialStepState)
  const callback = useRef(onStep)
  useEffect(() => { callback.current = onStep }, [onStep])

  useEffect(() => {
    if (!enabled || !ctor || !granted) return
    const onMotion = (event: DeviceMotionEvent) => {
      const a = event.accelerationIncludingGravity
      if (!a || a.x === null || a.y === null || a.z === null) return
      const result = detectStep(state.current, Math.hypot(a.x, a.y, a.z), performance.now())
      state.current = result.state
      if (result.step) callback.current()
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [enabled, ctor, granted])

  const request = useCallback(async () => {
    try { setGranted((await ctor?.requestPermission?.()) === 'granted') } catch { setGranted(false) }
  }, [ctor])

  return { needsPermission: needsPermission && !granted, request }
}
