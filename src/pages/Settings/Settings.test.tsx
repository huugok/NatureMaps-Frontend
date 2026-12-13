import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readBrowserPermission } from '../../services/browserPermissions'
import { renderWithProviders } from '../../test/renderWithProviders'
import { Settings } from './Settings'

vi.mock('../../services/browserPermissions', () => ({
  readBrowserPermission: vi.fn(),
  requestBrowserPermission: vi.fn(),
}))

const onBack = vi.fn()

describe('Settings', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(readBrowserPermission).mockReset()
    vi.mocked(readBrowserPermission).mockImplementation(async (kind) =>
      kind === 'geolocation' ? 'granted' : 'denied',
    )
  })

  it('muestra únicamente las secciones de idioma y permisos', async () => {
    renderWithProviders(<Settings language="es" onBack={onBack} />)

    expect(screen.getByText('Idioma base')).toBeInTheDocument()
    expect(screen.getByText('Permisos')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Descargas' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /cambiar de modo/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /catálogo de componentes/i })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /idioma/i })).toHaveAttribute('href', '/ajustes/idioma')
    expect(screen.getByRole('link', { name: /gestionar permisos/i })).toHaveAttribute('href', '/ajustes/permisos')

    await waitFor(() => {
      expect(screen.getByText('Concedido')).toBeInTheDocument()
      expect(screen.getByText('Denegado')).toBeInTheDocument()
    })
  })

  it('muestra el idioma recibido y permite cambiarlo y persistirlo al instante', async () => {
    renderWithProviders(<Settings language="va" onBack={onBack} />)

    expect(screen.getByRole('link', { name: /idioma/i })).toHaveTextContent('Valencià')
    expect(screen.getByRole('button', { name: 'Valencià' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'English' }))

    expect(localStorage.getItem('naturemaps.language')).toBe('en')
    await waitFor(() => {
      expect(screen.getByText('Base language')).toBeInTheDocument()
    })
  })

  it('refleja el estado real de ubicación y cámara en la sección de permisos', async () => {
    renderWithProviders(<Settings language="es" onBack={onBack} />)

    expect(screen.getByText('Ubicación')).toBeInTheDocument()
    expect(screen.getByText('Cámara')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Concedido')).toBeInTheDocument()
      expect(screen.getByText('Denegado')).toBeInTheDocument()
    })
  })
})
