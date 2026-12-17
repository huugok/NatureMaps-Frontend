import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readBrowserPermission } from '../../services/browserPermissions'
import { checkHealth } from '../../services/api'
import { nearbyRadiusToSlider } from '../../services/nearby'
import { renderWithProviders, TEST_TEACHER } from '../../test/renderWithProviders'
import { Settings } from './Settings'

vi.mock('../../services/api', () => ({ checkHealth: vi.fn() }))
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
    vi.mocked(checkHealth).mockReset()
    vi.mocked(checkHealth).mockResolvedValue(true)
  })

  it('muestra idioma, permisos y las opciones de la app', async () => {
    renderWithProviders(<Settings language="es" onBack={onBack} />)

    expect(screen.getByText('Idioma base')).toBeInTheDocument()
    expect(screen.getByText('Permisos')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Descargas' })).toHaveAttribute('href', '/ajustes/descargas')
    expect(screen.getByRole('link', { name: /catálogo de componentes/i })).toHaveAttribute('href', '/componentes')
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

  it('en modo aventura Ajustes usa el fondo y los colores del juego', async () => {
    localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode: 'aventura' }))
    vi.mocked(checkHealth).mockResolvedValue(true)
    renderWithProviders(<Settings language="es" onBack={onBack} />)
    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeInTheDocument()
    expect(document.querySelector('.adv-bg .adv-skin')).not.toBeNull()
    expect(screen.getByRole('button', { name: /cambiar de modo/i })).toBeInTheDocument()
    await screen.findByText('Conectado')
  })

  it('para quien pasea o juega, cambiar de modo alterna con botón; el profesor sigue en la lista de modos', async () => {
    vi.mocked(checkHealth).mockResolvedValue(true)
    const { unmount } = renderWithProviders(<Settings language="es" onBack={onBack} />)
    expect(screen.getByRole('button', { name: /cambiar de modo/i })).toBeInTheDocument()
    unmount()
    renderWithProviders(<Settings language="es" onBack={onBack} />, { user: TEST_TEACHER })
    expect(screen.getByRole('link', { name: /cambiar de modo/i })).toHaveAttribute('href', '/modo')
    await screen.findByText('Conectado')
  })

  it('muestra el modo actual como subtítulo', async () => {
    localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode: 'educativo' }))
    vi.mocked(checkHealth).mockResolvedValue(true)
    renderWithProviders(<Settings language="es" onBack={onBack} />, { user: TEST_TEACHER })
    expect(screen.getByText('Grupo escolar')).toBeInTheDocument()
    // El modo educativo no cambia: sin el aspecto del juego.
    expect(document.querySelector('.adv-skin')).toBeNull()
    await screen.findByText('Conectado')
  })

  it('indica si el servidor no responde', async () => {
    vi.mocked(checkHealth).mockResolvedValue(false)
    renderWithProviders(<Settings language="es" onBack={onBack} />)
    expect(screen.getAllByText('Comprobando…').length).toBeGreaterThan(0)
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument()
  })

  it('guarda el radio de plantas cercanas al mover el deslizador', () => {
    vi.mocked(checkHealth).mockResolvedValue(true)
    renderWithProviders(<Settings language="es" onBack={onBack} />)

    const slider = screen.getByLabelText('Radio para mostrar plantas cercanas (excepto en modo aventura)')
    expect(slider).toHaveValue(String(nearbyRadiusToSlider(1000)))
    expect(screen.getByText('1 km')).toBeInTheDocument()

    fireEvent.change(slider, { target: { value: String(nearbyRadiusToSlider(2000)) } })

    expect(localStorage.getItem('naturemaps:radius')).toBe('2000')
    expect(screen.getByText('2 km')).toBeInTheDocument()
  })

  it('recupera el radio guardado y lo muestra formateado', async () => {
    localStorage.setItem('naturemaps:radius', '700')
    vi.mocked(checkHealth).mockResolvedValue(true)
    renderWithProviders(<Settings language="es" onBack={onBack} />)

    expect(screen.getByLabelText('Radio para mostrar plantas cercanas (excepto en modo aventura)')).toHaveValue(String(nearbyRadiusToSlider(700)))
    expect(screen.getByText('700 m')).toBeInTheDocument()
    await screen.findByText('Conectado')
  })
})
