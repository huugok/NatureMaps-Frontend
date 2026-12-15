import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SESSION_STORAGE_KEY } from '../../services/auth'

vi.mock('../../services/greenAreas', () => ({ fetchGreenAreaAt: vi.fn() }))

import { fetchGreenAreaAt } from '../../services/greenAreas'
import { addDiscoveredZone, readDiscoveredZones, recordZoneAt, subscribeDiscoveredZones } from './discoveredZones'

const at = vi.mocked(fetchGreenAreaAt)
const login = (id: number) => localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ id, role: 'usuario', name: 'Nina' }))

describe('parques descubiertos', () => {
  beforeEach(() => { localStorage.clear(); at.mockReset(); login(1) })
  afterEach(() => localStorage.clear())

  it('guarda cada parque una sola vez y avisa solo cuando es nuevo', () => {
    const listener = vi.fn()
    const off = subscribeDiscoveredZones(listener)
    expect(addDiscoveredZone('jardin-del-turia')).toBe(true)
    expect(addDiscoveredZone('jardin-del-turia')).toBe(false)
    expect(readDiscoveredZones()).toEqual(['jardin-del-turia'])
    expect(listener).toHaveBeenCalledTimes(1)
    off()
  })

  it('cada usuaria tiene los suyos', () => {
    addDiscoveredZone('viveros')
    login(2)
    expect(readDiscoveredZones()).toEqual([])
  })

  it('sin sesión no guarda nada', () => {
    localStorage.removeItem(SESSION_STORAGE_KEY)
    expect(addDiscoveredZone('viveros')).toBe(false)
  })

  it('colorea el parque solo si el punto está dentro del contorno', async () => {
    at.mockResolvedValueOnce({ relation: 'inside', distance: 0, area: { groupSlug: 'viveros' } as never })
    expect(await recordZoneAt(39.48, -0.36)).toBe(true)
    at.mockResolvedValueOnce({ relation: 'near', distance: 40, area: { groupSlug: 'turia' } as never })
    expect(await recordZoneAt(39.48, -0.36)).toBe(false)
    at.mockResolvedValueOnce({ relation: null, distance: null, area: null })
    expect(await recordZoneAt(39.48, -0.36)).toBe(false)
    expect(readDiscoveredZones()).toEqual(['viveros'])
  })

  it('un fallo de red no rompe la captura', async () => {
    at.mockRejectedValueOnce(new Error('sin red'))
    await expect(recordZoneAt(39.48, -0.36)).resolves.toBe(false)
  })
})
