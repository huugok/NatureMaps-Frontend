import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SESSION_STORAGE_KEY } from '../services/auth'
import { TEST_USER } from '../test/renderWithProviders'
import { AuthProvider } from './AuthContext'
import { useAuth } from './useAuth'

function WhoAmI() {
  const { user } = useAuth()
  return <p>{user ? `Sesión de ${user.name}` : 'Sin sesión'}</p>
}

describe('AuthProvider', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('sin copia guardada no consulta al servidor', () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    render(<AuthProvider><WhoAmI /></AuthProvider>)
    expect(screen.getByText('Sin sesión')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sin conexión mantiene la sesión guardada (rutas y zonas descargadas)', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(TEST_USER))
    const fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetch)
    render(<AuthProvider><WhoAmI /></AuthProvider>)
    expect(screen.getByText('Sesión de Paseante')).toBeInTheDocument()
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(fetch.mock.calls[0]![1]).toMatchObject({ credentials: 'include' })
    expect(screen.getByText('Sesión de Paseante')).toBeInTheDocument()
  })

  it('si el servidor rechaza la sesión (401) la cierra', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(TEST_USER))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'Inicia sesión' }, { status: 401 })))
    render(<AuthProvider><WhoAmI /></AuthProvider>)
    expect(await screen.findByText('Sin sesión')).toBeInTheDocument()
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
  })

  it('actualiza la copia con lo que devuelve el servidor', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(TEST_USER))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ user: { ...TEST_USER, name: 'Ana' } })))
    render(<AuthProvider><WhoAmI /></AuthProvider>)
    expect(await screen.findByText('Sesión de Ana')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY)!).name).toBe('Ana')
  })
})
