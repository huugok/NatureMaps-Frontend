import { fireEvent, screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/renderWithProviders'
import { Home } from './Home'

function setMode(mode: string) {
  localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode }))
}

function renderHome() {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/modo" element={<p>Elegir modo</p>} />
    </Routes>,
  )
}

describe('Home', () => {
  beforeEach(() => localStorage.clear())

  it('sin modo elegido redirige a la selección de modo', () => {
    renderHome()
    expect(screen.getByText('Elegir modo')).toBeInTheDocument()
  })

  it('con modo muestra el hero del mockup y los accesos', () => {
    setMode('aventura')
    renderHome()

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hola, miles de plantas te están esperando')
    expect(screen.getByText('Ruzafa 24')).toBeInTheDocument()
    expect(screen.getByText('Murcia, VLC')).toBeInTheDocument()
    expect(screen.getByText('Día soleado, perfecto para una aventura')).toBeInTheDocument()
    expect(screen.getByText('19°C')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aventura' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Paseo' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('link', { name: /ver el mapa/i })).toHaveAttribute('href', '/mapa')
    expect(screen.getByRole('link', { name: /identificar una planta/i })).toHaveAttribute('href', '/escanear')
    expect(screen.getByRole('link', { name: /explorar rutas/i })).toHaveAttribute('href', '/rutas')
    expect(screen.getByRole('link', { name: /ficha de planta/i })).toHaveAttribute('href', '/ficha')
    expect(screen.getByRole('link', { name: /descubre valència/i })).toHaveAttribute('href', '/descubre')
  })

  it('cambia entre paseo y aventura desde el hero', () => {
    setMode('descubridor')
    renderHome()

    fireEvent.click(screen.getByRole('button', { name: 'Aventura' }))

    expect(screen.getByRole('button', { name: 'Aventura' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Paseo' })).toHaveAttribute('aria-pressed', 'false')
    expect(JSON.parse(localStorage.getItem('naturemaps:prefs') ?? '{}').mode).toBe('aventura')
  })

  it('muestra las rutas sugeridas del mockup y permite elegirlas con los puntos', () => {
    setMode('descubridor')
    renderHome()

    expect(screen.getByText('Hemos pensado en algunas rutas para ti')).toBeInTheDocument()
    expect(screen.getByText('Por la mañana')).toBeInTheDocument()
    expect(screen.getByText('Con amigos')).toBeInTheDocument()
    expect(screen.getByText('6 paradas')).toBeInTheDocument()
    expect(screen.getByText('fácil')).toBeInTheDocument()
    expect(screen.getByText('fallas')).toBeInTheDocument()

    const firstDot = screen.getByRole('button', { name: 'Ir a la ruta 1' })
    const thirdDot = screen.getByRole('button', { name: 'Ir a la ruta 3' })
    expect(firstDot).toHaveAttribute('aria-current', 'true')
    fireEvent.click(thirdDot)
    expect(thirdDot).toHaveAttribute('aria-current', 'true')
    expect(firstDot).not.toHaveAttribute('aria-current')
  })

  it('muestra la planta destacada de reserva hasta que llega el catálogo', () => {
    setMode('descubridor')
    renderHome()

    expect(screen.getByText('Planta destacada')).toBeInTheDocument()
    expect(screen.getByText('Lirio Africano')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ver la planta destacada/i })).toHaveAttribute('href', '/floracion')
  })

  it('traduce las rutas y la planta destacada al valenciano', () => {
    setMode('descubridor')
    localStorage.setItem('naturemaps.language', 'va')
    renderHome()

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hola, milers de plantes t’estan esperant')
    expect(screen.getByRole('button', { name: 'Passeig' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Hem pensat en algunes rutes per a tu')).toBeInTheDocument()
    expect(screen.getByText('Pel matí')).toBeInTheDocument()
    expect(screen.getByText('Liri Africà')).toBeInTheDocument()
  })
})
