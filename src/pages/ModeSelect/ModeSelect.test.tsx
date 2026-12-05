import { fireEvent, screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderWithProviders, TEST_TEACHER } from '../../test/renderWithProviders'
import type { SessionUser } from '../../types/auth'
import { ModeSelect } from './ModeSelect'

function renderModeSelect(user?: SessionUser) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<ModeSelect />} />
      <Route path="/inicio" element={<p>Pantalla de inicio</p>} />
    </Routes>,
    user ? { user } : {},
  )
}

describe('ModeSelect', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.mode
  })

  it('a una cuenta personal le ofrece los modos personales, sin el educativo', () => {
    renderModeSelect()
    expect(screen.getByRole('button', { name: /modo aventura/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /paseo tranquilo/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /solo lo esencial/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /grupo escolar/i })).not.toBeInTheDocument()
  })

  it('a un profesor le ofrece los cuatro modos', () => {
    renderModeSelect(TEST_TEACHER)
    expect(screen.getByRole('button', { name: /modo aventura/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /paseo tranquilo/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /solo lo esencial/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /grupo escolar/i })).toBeInTheDocument()
  })

  it('al elegir uno lo guarda y va al inicio', () => {
    renderModeSelect()
    fireEvent.click(screen.getByRole('button', { name: /modo aventura/i }))
    expect(screen.getByText('Pantalla de inicio')).toBeInTheDocument()
    expect(document.documentElement.dataset.mode).toBe('aventura')
    expect(JSON.parse(localStorage.getItem('naturemaps:prefs')!)).toEqual({ mode: 'aventura' })
  })
})
