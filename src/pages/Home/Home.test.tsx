import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/renderWithProviders'
import { Home } from './Home'

function renderHome() {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/modo" element={<p>Elegir modo</p>} />
      <Route path="/aventura" element={<p>Intro aventura</p>} />
      <Route path="/aventura/juego" element={<p>Juego aventura</p>} />
    </Routes>,
  )
}

describe('Home', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('sin modo elegido redirige a la selección de modo', () => {
    renderHome()
    expect(screen.getByText('Elegir modo')).toBeInTheDocument()
  })

  it('con modo muestra su nombre y los accesos', () => {
    localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode: 'descubridor' }))
    renderHome()
    expect(screen.getByText('PASEO TRANQUILO')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /identificar una planta/i })).toHaveAttribute('href', '/escanear')
    expect(screen.getByRole('link', { name: /ver el mapa/i })).toHaveAttribute('href', '/mapa')
    expect(screen.getByRole('link', { name: /explorar rutas/i })).toHaveAttribute('href', '/rutas')
    expect(screen.getByRole('link', { name: /ficha de planta/i })).toHaveAttribute('href', '/ficha')
  })

  it('en modo aventura lleva a la intro la primera vez y luego al juego', () => {
    localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode: 'aventura' }))
    const first = renderHome()
    expect(screen.getByText('Intro aventura')).toBeInTheDocument()
    first.unmount()
    sessionStorage.setItem('naturemaps:adventure-intro', '1')
    renderHome()
    expect(screen.getByText('Juego aventura')).toBeInTheDocument()
  })
})
