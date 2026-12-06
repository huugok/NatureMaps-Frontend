import { describe, expect, it } from 'vitest'
import { angleDelta, bearingBetween, offsetForDelta } from './useHeading'

describe('anclaje por brújula', () => {
  it('rumbo al norte y al este', () => {
    expect(bearingBetween({ latitude: 39.47, longitude: -0.37 }, { latitude: 39.48, longitude: -0.37 })).toBeCloseTo(0, 3)
    expect(bearingBetween({ latitude: 39.47, longitude: -0.37 }, { latitude: 39.47, longitude: -0.36 })).toBeCloseTo(90, 0)
  })
  it('la diferencia da la vuelta por el camino corto', () => {
    expect(angleDelta(10, 350)).toBe(20)
    expect(angleDelta(350, 10)).toBe(-20)
  })
  it('la planta a 30° a la derecha queda en el borde derecho de la pantalla', () => {
    expect(offsetForDelta(30, 400)).toBeCloseTo(200, 5)
    expect(offsetForDelta(-15, 400)).toBeCloseTo(-100, 5)
  })
})
