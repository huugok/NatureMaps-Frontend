import { act, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AdventureState } from '../../services/adventure'
import { renderWithProviders } from '../../test/renderWithProviders'
import { clearAdventureStateCache, replaceAdventureState } from './adventureState'
import { SeedCounter } from './SeedCounter'

function stateWith(seeds: number, unlocked = true): AdventureState {
  return { profile: { applied: {} }, seeds: { unlocked, packs: 0, seeds, perHunt: 5 } } as unknown as AdventureState
}

describe('contador de semillas', () => {
  beforeEach(() => { localStorage.clear(); clearAdventureStateCache() })
  afterEach(() => clearAdventureStateCache())

  it('no sale hasta que se gana el primer sobre', () => {
    replaceAdventureState(stateWith(0, false))
    renderWithProviders(<SeedCounter />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('enseña las semillas, avisa cuando son pocas y suma al abrir un sobre', async () => {
    replaceAdventureState(stateWith(2))
    renderWithProviders(<SeedCounter />)
    expect(screen.getByRole('button', { name: /Pocas semillas: 2/ })).toBeInTheDocument()
    act(() => replaceAdventureState(stateWith(7)))
    expect(await screen.findByRole('button', { name: 'Semillas: 7' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Semillas: 7' })).toHaveTextContent('7'), { timeout: 2000 })
  })
})
