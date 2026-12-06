import { beforeAll, describe, expect, it, vi } from 'vitest'
import { installSimulatedGeolocation, setSimulatedPosition, simulatedPosition, subscribeSimulatedPosition, walkSimulated } from './simulatedLocation'

describe('posición simulada', () => {
  // La primera vez recarga la página (en jsdom no hace nada); después ya funciona sin recargar.
  beforeAll(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); setSimulatedPosition({ latitude: 39.47, longitude: -0.376 }); installSimulatedGeolocation() })

  it('guarda la posición y avisa a quien la escucha', () => {
    const listener = vi.fn()
    const off = subscribeSimulatedPosition(listener)
    setSimulatedPosition({ latitude: 39.47, longitude: -0.376 })
    expect(simulatedPosition()).toEqual({ latitude: 39.47, longitude: -0.376 })
    expect(listener).toHaveBeenCalled()
    off()
  })

  it('al caminar hacia el norte sube la latitud y la longitud no cambia', () => {
    setSimulatedPosition({ latitude: 39.47, longitude: -0.376 })
    walkSimulated(50, 0)
    expect(simulatedPosition()!.latitude).toBeGreaterThan(39.47)
    expect(simulatedPosition()!.longitude).toBeCloseTo(-0.376, 9)
  })

  it('al caminar hacia el este sube la longitud', () => {
    setSimulatedPosition({ latitude: 39.47, longitude: -0.376 })
    walkSimulated(0, 100)
    expect(simulatedPosition()!.longitude).toBeGreaterThan(-0.376)
  })
})
