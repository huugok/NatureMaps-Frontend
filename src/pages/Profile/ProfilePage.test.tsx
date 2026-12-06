import { fireEvent, screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, TEST_USER } from '../../test/renderWithProviders'
import type { StudentUser } from '../../types/auth'
import { Settings } from '../Settings'
import { ProfilePage } from './ProfilePage'

const STUDENT: StudentUser = {
  kind: 'student', id: 9, name: 'Alumna', firstName: 'Alumna', lastName: 'Test', email: 'alumna@test.es',
  role: 'alumno', classCode: 'ABC123', className: '4º B',
}

function renderProfile(mode: string | null, user: typeof TEST_USER | StudentUser = TEST_USER) {
  localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode }))
  return renderWithProviders(
    <Routes>
      <Route path="/perfil" element={<ProfilePage />} />
      <Route path="/" element={<p>Portada</p>} />
    </Routes>,
    { route: '/perfil', user },
  )
}

describe('Mi perfil', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('muestra la cuenta y, en modo aventura, sus datos del juego', () => {
    renderProfile('aventura')
    expect(screen.getByRole('heading', { name: 'Mi perfil' })).toBeInTheDocument()
    expect(screen.getByText(TEST_USER.name)).toBeInTheDocument()
    expect(screen.getByText('Cuenta personal')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Modo aventura/ })).toHaveAttribute('href', '/aventura/datos')
  })

  it('un alumno ve su clase y no los datos del juego', () => {
    renderProfile('educativo', STUDENT)
    expect(screen.getByText('Alumno · 4º B')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Modo aventura/ })).not.toBeInTheDocument()
  })

  it('cierra sesión desde el perfil', async () => {
    const fetchMock = vi.fn(async () => Response.json({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    renderProfile('aventura')
    fireEvent.click(screen.getByRole('button', { name: /Cerrar sesión/ }))
    expect(await screen.findByText('Portada')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/auth/logout'), expect.anything())
  })

  it('Ajustes ya no muestra los datos de la cuenta ni cerrar sesión', () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: 'ok' })))
    localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode: 'aventura' }))
    renderWithProviders(<Settings language="es" onBack={() => {}} />)
    expect(screen.queryByText('Cerrar sesión')).not.toBeInTheDocument()
    expect(screen.queryByText(TEST_USER.email)).not.toBeInTheDocument()
  })
})
