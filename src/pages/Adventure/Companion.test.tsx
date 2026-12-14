import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderWithProviders'

const nearby = vi.hoisted(() => ({ value: null as { speciesId: number } | null }))
vi.mock('./useNearbyTarget', () => ({ useNearbyTarget: () => ({ nearby: nearby.value, settled: true }) }))
vi.mock('../../services/adventure', () => ({ getAdventureCatalog: vi.fn() }))

import { getAdventureCatalog } from '../../services/adventure'
import { Companion } from './Companion'

// 9 especies: la 1 está en un solo sitio (rara) y la 9 en muchos (común).
const catalog = { species: Array.from({ length: 9 }, (_, i) => ({ speciesId: i + 1, scientificName: `Sp ${i + 1}`, locations: i === 0 ? 1 : (i + 1) * 10, captured: false, capturedAt: null })) }

describe('compañero murciélago', () => {
  beforeEach(() => {
    nearby.value = null
    vi.mocked(getAdventureCatalog).mockReset()
    vi.mocked(getAdventureCatalog).mockResolvedValue(catalog as never)
  })

  it('se ve siempre y no avisa si no hay planta cerca', () => {
    renderWithProviders(<Companion />)
    expect(screen.getByRole('img', { name: /murciélago/i })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(getAdventureCatalog).not.toHaveBeenCalled()
  })

  it('avisa cuando la planta cercana es rara', async () => {
    nearby.value = { speciesId: 1 }
    renderWithProviders(<Companion />)
    expect(await screen.findByRole('status')).toHaveTextContent(/planta rara/i)
    expect(screen.getByTestId('companion')).toHaveAttribute('data-alerting', 'true')
  })

  it('no avisa si la planta cercana es común', async () => {
    nearby.value = { speciesId: 9 }
    renderWithProviders(<Companion />)
    await waitFor(() => expect(getAdventureCatalog).toHaveBeenCalled())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('si el catálogo falla, el compañero sigue sin avisar y sin romper', async () => {
    nearby.value = { speciesId: 1 }
    vi.mocked(getAdventureCatalog).mockRejectedValue(new Error('sin red'))
    renderWithProviders(<Companion />)
    await waitFor(() => expect(getAdventureCatalog).toHaveBeenCalled())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
