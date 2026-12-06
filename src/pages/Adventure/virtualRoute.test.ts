import { describe, expect, it } from 'vitest'
import { STRIDE_METERS, VIRTUAL_ZONE_METERS, buildVirtualRoute, detectStep, initialStepState, moveAlong } from './virtualRoute'
import { distanceMeters } from './RouteOverlay'
import { bearingBetween } from './useHeading'

const ORIGIN = { latitude: 39.47, longitude: -0.376 }
const STOPS = [
  { speciesId: 1, scientificName: 'Citrus x aurantium' },
  { speciesId: 2, scientificName: 'Platanus orientalis' },
  { speciesId: 3, scientificName: 'Olea europaea' },
]

describe('ruta virtual', () => {
  it('moveAlong avanza la distancia pedida hacia el rumbo', () => {
    const north = moveAlong(ORIGIN, 0, 10)
    expect(distanceMeters(ORIGIN, north)).toBeCloseTo(10, 0)
    expect(bearingBetween(ORIGIN, north)).toBeCloseTo(0, 0)
    expect(bearingBetween(ORIGIN, moveAlong(ORIGIN, 90, 10))).toBeCloseTo(90, 0)
  })

  it('la primera parada queda delante, a unos 10 pasos, y la zona salta a unos 5', () => {
    const route = buildVirtualRoute('virtual-1', ORIGIN, 90, STOPS, 1)
    const first = route.stops[0]
    const to = { latitude: first.latitude as number, longitude: first.longitude as number }
    expect(bearingBetween(ORIGIN, to)).toBeCloseTo(90, 0)
    const steps = (distanceMeters(ORIGIN, to) - VIRTUAL_ZONE_METERS) / STRIDE_METERS
    expect(steps).toBeGreaterThan(3)
    expect(steps).toBeLessThan(7)
    expect(route.stops).toHaveLength(3)
    expect(route.stops.every((s) => !s.captured)).toBe(true)
  })

  it('las dos rutas giran hacia lados contrarios en la segunda parada', () => {
    const right = buildVirtualRoute('a', ORIGIN, 0, STOPS, 1).stops[1]
    const left = buildVirtualRoute('b', ORIGIN, 0, STOPS, -1).stops[1]
    expect((right.longitude as number) - ORIGIN.longitude).toBeGreaterThan(0)
    expect((left.longitude as number) - ORIGIN.longitude).toBeLessThan(0)
  })
})

describe('detector de pasos', () => {
  const walk = (samples: number[], interval = 500) => {
    let state = initialStepState
    let steps = 0
    samples.forEach((magnitude, i) => {
      const result = detectStep(state, magnitude, 1000 + i * interval)
      state = result.state
      if (result.step) steps++
    })
    return steps
  }

  it('cuenta un paso por cada pico de aceleración', () => {
    const pattern = [9.8, 9.8, 9.8, 13, 9.8, 9.8, 13.2, 9.8, 9.8, 13.1, 9.8]
    expect(walk(pattern)).toBe(3)
  })

  it('cuenta también el balanceo suave de andar normal (sin trotar)', () => {
    const pattern = [9.8, 9.8, 9.8, 10.8, 9.8, 9.8, 10.9, 9.8, 9.8, 10.8, 9.8]
    expect(walk(pattern)).toBe(3)
  })

  it('con el móvil quieto no cuenta nada y descarta rebotes seguidos', () => {
    expect(walk(Array(30).fill(9.8))).toBe(0)
    expect(walk([9.8, 9.8, 9.8, 13, 9.8, 13, 9.8, 9.8], 100)).toBe(1)
  })
})
