import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocation } from 'react-router-dom'
import { renderWithProviders } from '../../test/renderWithProviders'
import { Companion, COMPANION_ALERT_DELAY_MS } from './Companion'
import type { NearbyNudge } from './nudges'

function WhereAmI() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

const plant = (id: number): NearbyNudge => ({ speciesId: id, name: 'Ficus', distance: 120, direction: 'n', latitude: 39.4701, longitude: -0.3762 })
const view = (nearby: NearbyNudge | null) => renderWithProviders(<><Companion nearby={nearby} /><WhereAmI /></>)

describe('compañero murciélago', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('se ve y no dice nada si no hay planta cerca', () => {
    view(null)
    expect(screen.getByRole('button', { name: /murciélago/i })).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(COMPANION_ALERT_DELAY_MS + 1000) })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('al tocarlo suelta un corazón y anima a cazar 5 plantas, y luego se calla', () => {
    const { container } = view(null)
    fireEvent.click(screen.getByRole('button', { name: /murciélago/i }))
    expect(screen.getByRole('status')).toHaveTextContent('¡A por esas 5 plantas!')
    expect(container.querySelectorAll('.companion__heart')).toHaveLength(1)
    act(() => { vi.advanceTimersByTime(3300) })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(container.querySelectorAll('.companion__heart')).toHaveLength(0)
  })

  it('a los pocos segundos avisa de la planta cercana, no antes', () => {
    view(plant(41))
    act(() => { vi.advanceTimersByTime(COMPANION_ALERT_DELAY_MS - 500) })
    expect(screen.queryByText('¡Hay una planta cerca!')).not.toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(600) })
    expect(screen.getByText('¡Hay una planta cerca!')).toBeInTheDocument()
    expect(screen.getByText(/Ficus, a 120 m/)).toBeInTheDocument()
  })

  it('«Llévame al mapa» abre el mapa centrado en esa planta', () => {
    view(plant(42))
    act(() => { vi.advanceTimersByTime(COMPANION_ALERT_DELAY_MS + 100) })
    fireEvent.click(screen.getByRole('button', { name: 'Llévame al mapa' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/mapa?verEspecie=42&lat=39.4701&lon=-0.3762')
  })

  it('al cerrar el aviso no vuelve a salir para la misma planta', () => {
    const first = view(plant(43))
    act(() => { vi.advanceTimersByTime(COMPANION_ALERT_DELAY_MS + 100) })
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByText('¡Hay una planta cerca!')).not.toBeInTheDocument()
    first.unmount()
    view(plant(43))
    act(() => { vi.advanceTimersByTime(COMPANION_ALERT_DELAY_MS + 100) })
    expect(screen.queryByText('¡Hay una planta cerca!')).not.toBeInTheDocument()
  })

  it('sin coordenadas lleva al mapa por la especie', () => {
    view({ speciesId: 44, name: 'Olivo', distance: 80, direction: 'e' })
    act(() => { vi.advanceTimersByTime(COMPANION_ALERT_DELAY_MS + 100) })
    fireEvent.click(screen.getByRole('button', { name: 'Llévame al mapa' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/mapa?verEspecie=44')
    expect(screen.getByTestId('where')).not.toHaveTextContent('lat=')
  })
})
