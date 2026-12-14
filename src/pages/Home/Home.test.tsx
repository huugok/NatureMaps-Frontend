import { fireEvent, screen, waitFor } from '@testing-library/react'
import { useEffect, useState, type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearWeatherCache } from '../../services/weather'
import { renderWithProviders } from '../../test/renderWithProviders'
import { useAuth } from '../../context/useAuth'
import { Home } from './Home'

function setMode(mode: string) {
  localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode }))
}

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

/** Entra como tras el login o «Cambiar de modo»: la elección de modo está pendiente. */
function Choosing({ children }: { children: ReactNode }) {
  const { startModeChoice } = useAuth()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    startModeChoice()
    setReady(true)
  }, [startModeChoice])
  return ready ? <>{children}</> : null
}

function renderChoosing() {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<Choosing><Home /></Choosing>} />
      <Route path="/aventura" element={<p>Intro aventura</p>} />
      <Route path="/aventura/juego" element={<p>Juego aventura</p>} />
    </Routes>,
  )
}

describe('Home', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    clearWeatherCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: undefined,
    })
  })

  it('sin modo elegido redirige a la selección de modo', () => {
    renderHome()
    expect(screen.getByText('Elegir modo')).toBeInTheDocument()
  })

  it('con modo muestra el hero sin barra falsa del móvil y los accesos correctos', () => {
    setMode('descubridor')
    renderHome()

    expect(screen.queryByText('9:41')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hola, miles de plantas te están esperando')
    expect(screen.getByText('Ruzafa, VLC')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Paseo' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Aventura' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('link', { name: /ver el mapa/i })).toHaveAttribute('href', '/mapa')
    expect(screen.getByRole('link', { name: /identificar una planta/i })).toHaveAttribute('href', '/escanear')
    expect(screen.getByRole('link', { name: /explorar rutas/i })).toHaveAttribute('href', '/rutas')
    expect(screen.getByRole('link', { name: /ficha de planta/i })).toHaveAttribute('href', '/catalogo')
    expect(screen.getByRole('link', { name: /descubre valència/i })).toHaveAttribute('href', '/descubre')
  })

  it('al elegir Aventura se guarda el modo y se abre el juego', () => {
    setMode('descubridor')
    renderHome()

    fireEvent.click(screen.getByRole('button', { name: 'Aventura' }))

    expect(screen.getByText('Intro aventura')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('naturemaps:prefs') ?? '{}').mode).toBe('aventura')
  })

  it('eligiendo modo (tras el login o «Cambiar de modo») muestra el selector aunque el modo guardado sea aventura, sin ninguno marcado', () => {
    setMode('aventura')
    renderChoosing()

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hola, miles de plantas te están esperando')
    expect(screen.getByRole('button', { name: 'Paseo' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Aventura' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText('Intro aventura')).not.toBeInTheDocument()
  })

  it('eligiendo modo, pulsar Aventura abre el juego y pulsar Paseo se queda en el Inicio con Paseo marcado', async () => {
    setMode('aventura')
    const first = renderChoosing()
    fireEvent.click(screen.getByRole('button', { name: 'Aventura' }))
    // La pastilla se desliza a Aventura antes de abrir el juego.
    expect(screen.getByRole('button', { name: 'Aventura' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByText('Intro aventura')).toBeInTheDocument()
    first.unmount()

    setMode('aventura')
    renderChoosing()
    fireEvent.click(screen.getByRole('button', { name: 'Paseo' }))
    await waitFor(() => expect(JSON.parse(localStorage.getItem('naturemaps:prefs') ?? '{}').mode).toBe('descubridor'))
    expect(screen.getByRole('button', { name: 'Paseo' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('muestra las rutas sugeridas de reserva si no hay catálogo y permite elegirlas con los puntos', () => {
    setMode('descubridor')
    renderHome()

    expect(screen.getByText('Hemos pensado en algunas rutas para ti')).toBeInTheDocument()
    expect(screen.getByText('Por la mañana')).toBeInTheDocument()
    expect(screen.getByText('Con amigos')).toBeInTheDocument()
    expect(screen.getByText('6 paradas')).toBeInTheDocument()

    const firstDot = screen.getByRole('button', { name: 'Ir a la ruta 1' })
    const thirdDot = screen.getByRole('button', { name: 'Ir a la ruta 3' })
    expect(firstDot).toHaveAttribute('aria-current', 'true')
    fireEvent.click(thirdDot)
    expect(thirdDot).toHaveAttribute('aria-current', 'true')
    expect(firstDot).not.toHaveAttribute('aria-current')
  })

  it('carga rutas reales del backend y enlaza cada tarjeta a su ficha /rutas/:id', async () => {
    setMode('descubridor')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/routes')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                total: 2,
                routes: [
                  {
                    id: 14,
                    name: 'Jardines del Turia',
                    theme: 'botanica',
                    shape: 'circular',
                    lengthCategory: 'corta',
                    distanceMeters: 2400,
                    durationSeconds: 1800,
                    start: { latitude: 39.47, longitude: -0.37 },
                    description: 'Paseo botánico',
                    stopsCount: 5,
                    userId: 1,
                    origin: 'Predeterminado',
                  },
                  {
                    id: 27,
                    name: 'Centro histórico verde',
                    theme: 'mixta',
                    shape: 'lineal',
                    lengthCategory: 'media',
                    distanceMeters: 4200,
                    durationSeconds: 3600,
                    start: { latitude: 39.47, longitude: -0.37 },
                    description: 'Ruta mixta',
                    stopsCount: 8,
                    userId: 1,
                    origin: 'Predeterminado',
                  },
                ],
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 404 }))
      }),
    )

    renderHome()

    await waitFor(() => {
      expect(screen.getByText('Jardines del Turia')).toBeInTheDocument()
    })
    expect(screen.getByRole('link', { name: /Jardines del Turia/i })).toHaveAttribute('href', '/rutas/14')
    expect(screen.getByRole('link', { name: /Centro histórico verde/i })).toHaveAttribute('href', '/rutas/27')
  })

  it('actualiza temperatura y descripción del tiempo desde Open-Meteo', async () => {
    setMode('descubridor')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('open-meteo.com')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                current: { temperature_2m: 23.4, weather_code: 61, is_day: 1 },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 404 }))
      }),
    )

    renderHome()

    await waitFor(() => {
      expect(screen.getByText('23°C')).toBeInTheDocument()
    })
    expect(screen.getByText('Lluvia hoy, lleva paraguas')).toBeInTheDocument()
  })

  it('actualiza ubicación y temperatura según la geolocalización del dispositivo', async () => {
    setMode('descubridor')
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((success: PositionCallback) =>
          success({
            coords: { latitude: 39.485, longitude: -0.358 },
          } as GeolocationPosition),
        ),
      },
    })

    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('open-meteo.com')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              current: { temperature_2m: 18.2, weather_code: 0, is_day: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
      }
      if (url.includes('nominatim.openstreetmap.org')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ address: { neighbourhood: 'Benimaclet', city: 'València' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 404 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    renderHome()

    await waitFor(() => {
      expect(screen.getByText('Benimaclet, VLC')).toBeInTheDocument()
    })
    expect(screen.getByText('18°C')).toBeInTheDocument()
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('latitude=39.485')),
    ).toBe(true)
  })

  it('mantiene Ruzafa y su temperatura por defecto si se deniega la ubicación', async () => {
    setMode('descubridor')
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((_success: PositionCallback, error?: PositionErrorCallback) =>
          error?.({ code: 1, message: 'denied' } as GeolocationPositionError),
        ),
      },
    })

    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('open-meteo.com')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              current: { temperature_2m: 14.0, weather_code: 2, is_day: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
      }
      return Promise.resolve(new Response(JSON.stringify({}), { status: 404 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    renderHome()

    await waitFor(() => {
      expect(screen.getByText('14°C')).toBeInTheDocument()
    })
    expect(screen.getByText('Ruzafa, VLC')).toBeInTheDocument()
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('latitude=39.4626')),
    ).toBe(true)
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

  it('en modo aventura lleva a la intro la primera vez y luego al juego', () => {
    localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode: 'aventura' }))
    const first = renderHome()
    expect(screen.getByText('Intro aventura')).toBeInTheDocument()
    first.unmount()
    sessionStorage.setItem('naturemaps:adventure-intro', '1')
    renderHome()
    expect(screen.getByText('Juego aventura')).toBeInTheDocument()
  })

  it('el botón «Modo juego» de la tarjeta de aventura entra en el juego', async () => {
    setMode('aventura')
    renderChoosing()
    expect(screen.getByRole('link', { name: /escanear ahora/i })).toHaveAttribute('href', '/escanear')
    fireEvent.click(screen.getByRole('button', { name: 'Modo juego' }))
    expect(await screen.findByText(/(Intro|Juego) aventura/)).toBeInTheDocument()
  })
})
