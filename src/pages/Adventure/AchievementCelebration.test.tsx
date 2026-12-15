import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderWithProviders'
import { AchievementCelebration } from './AchievementCelebration'
import * as music from './music'

const items = [{ kind: 'achievement', id: 'first_capture' }] as Parameters<typeof AchievementCelebration>[0]['items']

describe('AchievementCelebration', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(music, 'playAchievementSound').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('se queda abierta sin cerrarse sola y los destellos siguen hasta que se cierra', () => {
    const stop = vi.fn()
    const shimmer = vi.spyOn(music, 'startAchievementShimmer').mockReturnValue(stop)
    const onClose = vi.fn()
    const view = renderWithProviders(<AchievementCelebration items={items} form="neutro" onClose={onClose} />)

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(shimmer).toHaveBeenCalledTimes(1)
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(stop).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /seguir/i }))
    expect(onClose).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(stop).toHaveBeenCalledTimes(1)
  })
})
