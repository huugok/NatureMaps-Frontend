import { useCallback, useEffect, useState } from 'react'

/** Ángulo de visión horizontal aproximado de la cámara trasera de un móvil. */
export const FIELD_OF_VIEW = 60

/** Rumbo (0–360°, 0 = norte) desde un punto hasta otro. */
export function bearingBetween(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180
  const dLon = (to.longitude - from.longitude) * rad
  const y = Math.sin(dLon) * Math.cos(to.latitude * rad)
  const x = Math.cos(from.latitude * rad) * Math.sin(to.latitude * rad) - Math.sin(from.latitude * rad) * Math.cos(to.latitude * rad) * Math.cos(dLon)
  return (Math.atan2(y, x) / rad + 360) % 360
}

/** Diferencia de ángulos normalizada a (-180, 180]: positivo = a la derecha de donde mira el móvil. */
export function angleDelta(target: number, heading: number): number {
  let delta = (target - heading) % 360
  if (delta > 180) delta -= 360
  if (delta <= -180) delta += 360
  return delta
}

/** Desplazamiento horizontal en píxeles de un objeto anclado a `delta` grados del centro de la cámara. */
export function offsetForDelta(delta: number, screenWidth: number): number {
  return (delta / FIELD_OF_VIEW) * screenWidth
}

type IOSOrientationEvent = DeviceOrientationEvent & { webkitCompassHeading?: number }
type IOSOrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

/**
 * Hacia dónde mira el móvil (brújula). En iPhone hace falta pedir permiso con un toque
 * (`request`); en Android funciona directamente. En un ordenador no hay sensor:
 * `supported` queda en false y la zona se queda fija en pantalla.
 */
export function useHeading() {
  const ctor = typeof window !== 'undefined' ? (window.DeviceOrientationEvent as IOSOrientationCtor | undefined) : undefined
  const needsPermission = typeof ctor?.requestPermission === 'function'
  const [granted, setGranted] = useState(!needsPermission)
  const [heading, setHeading] = useState<number | null>(null)

  useEffect(() => {
    if (!ctor || !granted) return
    const onOrientation = (event: Event) => {
      const e = event as IOSOrientationEvent
      if (typeof e.webkitCompassHeading === 'number') setHeading(e.webkitCompassHeading)
      else if (e.alpha !== null && e.alpha !== undefined && (e.absolute || event.type === 'deviceorientationabsolute')) setHeading((360 - e.alpha) % 360)
    }
    window.addEventListener('deviceorientationabsolute', onOrientation)
    window.addEventListener('deviceorientation', onOrientation)
    return () => {
      window.removeEventListener('deviceorientationabsolute', onOrientation)
      window.removeEventListener('deviceorientation', onOrientation)
    }
  }, [ctor, granted])

  const request = useCallback(async () => {
    try {
      const result = await ctor?.requestPermission?.()
      setGranted(result === 'granted')
    } catch {
      setGranted(false)
    }
  }, [ctor])

  return { heading, needsPermission: needsPermission && !granted, request }
}
