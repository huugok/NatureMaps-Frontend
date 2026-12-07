import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderWithProviders'
import { savedRoute } from '../../test/routeOfflineFixtures'
import { createMemoryRouteStore, notifyRouteDownloads, setOfflineRouteStore } from '../../services/offlineRouteStorage'
import {
  finishRouteProgress,
  loadActiveRouteProgress,
  loadRouteProgress,
  saveRouteProgress,
  setApproachingRouteId,
  startRouteProgress,
} from '../../services/routeProgress'
import { RoutesList } from './RoutesList'
import type { RouteSummary } from '../../services/routes'

// El listado habla con GET /routes a través de services/routes; se simula el
// servicio (el contrato HTTP lo cubren los tests del backend).
vi.mock('../../services/routes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/routes')>()
  return {
    ...actual,
    fetchRouteList: vi.fn(),
  }
})

import { fetchRouteList } from '../../services/routes'

const mockFetchRouteList = vi.mocked(fetchRouteList)

function route(overrides: Partial<RouteSummary> = {}): RouteSummary {
  return {
    id: 1,
    name: 'Azahar y sombra del Carmen',
    theme: 'botanica',
    shape: 'circular',
    lengthCategory: 'corta',
    distanceMeters: 2100,
    durationSeconds: 1740,
    start: { latitude: 39.4699, longitude: -0.3763 },
    description: 'Un paseo corto por el casco antiguo.',
    stopsCount: 4,
    userId: 1,
    origin: 'Predeterminado',
    ...overrides,
  }
}

afterEach(() => {
  setOfflineRouteStore()
  window.localStorage.clear()
})

describe('RoutesList', () => {
  it('marca solo las descargas completas y actualiza la marca al borrarlas', async () => {
    const store = createMemoryRouteStore()
    setOfflineRouteStore(store)
    await store.put(savedRoute(1))
    const legacy = savedRoute(2)
    delete legacy.tiles
    await store.put(legacy)
    mockFetchRouteList.mockResolvedValue([route(), route({ id: 2, name: 'Ruta pendiente' })])
    renderWithProviders(<RoutesList />, { route: '/rutas' })
    const saved = await screen.findByRole('button', { name: 'Azahar y sombra del Carmen' })
    expect(await within(saved).findByText('Disponible sin conexión')).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: 'Ruta pendiente' })).queryByText('Disponible sin conexión')).toBeNull()
    await store.delete(1)
    notifyRouteDownloads()
    await waitFor(() => expect(within(saved).queryByText('Disponible sin conexión')).toBeNull())
  })
  it('lista las rutas con nombre, tema, forma, longitud, duración y paradas', async () => {
    mockFetchRouteList.mockResolvedValue([
      route(),
      route({
        id: 2,
        name: 'Monumentos del casco antiguo',
        theme: 'cultural',
        shape: 'lineal',
        distanceMeters: 2300,
        durationSeconds: 1900,
        stopsCount: 6,
      }),
    ])

    renderWithProviders(<RoutesList />, { route: '/rutas' })

    expect(await screen.findByText('Azahar y sombra del Carmen')).toBeInTheDocument()
    expect(screen.getByText('Monumentos del casco antiguo')).toBeInTheDocument()
    expect(screen.getByText('Botánica')).toBeInTheDocument()
    expect(screen.getByText('Cultural')).toBeInTheDocument()
    // La forma también se distingue: anillo o recta.
    expect(screen.getByText('Circular')).toBeInTheDocument()
    expect(screen.getByText('Lineal')).toBeInTheDocument()
    // Distancias y duraciones formateadas (29 min = 1740 s).
    expect(screen.getAllByText('2,1 km')).toHaveLength(1)
    expect(screen.getByText('2,3 km')).toBeInTheDocument()
    expect(screen.getByText('29 min')).toBeInTheDocument()
    expect(screen.getByText('6 paradas')).toBeInTheDocument()
  })

  it('muestra carga, error con reintento y estado vacío', async () => {
    mockFetchRouteList.mockRejectedValueOnce(new Error('GET /routes → 500'))
    const user = userEvent.setup()
    renderWithProviders(<RoutesList />, { route: '/rutas' })

    expect(screen.getByRole('status')).toHaveTextContent('Cargando rutas…')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    mockFetchRouteList.mockResolvedValueOnce([])
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Aún no hay rutas')).toBeInTheDocument()
    expect(mockFetchRouteList).toHaveBeenCalledTimes(2)
  })

  it('abre la ficha de la ruta al tocar su tarjeta', async () => {
    const user = userEvent.setup()
    mockFetchRouteList.mockResolvedValue([route()])
    // Con las dos rutas montadas: la tarjeta debe navegar a /rutas/:id.
    render(
      <MemoryRouter initialEntries={['/rutas']}>
        <Routes>
          <Route path="/rutas" element={<RoutesList />} />
          <Route path="/rutas/:id" element={<p>Ficha de ruta</p>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.click(await screen.findByRole('button', { name: 'Azahar y sombra del Carmen' }))
    expect(screen.getByText('Ficha de ruta')).toBeInTheDocument()
  })

  it('NM-20 PA1: marca una ruta completada en el catálogo y permite reiniciarla', async () => {
    const user = userEvent.setup()
    saveRouteProgress({
      routeId: 1,
      startedAt: 1700000000000,
      currentStop: 4,
      discoveredStopIds: ['planta-1', 'planta-2', 'planta-3', 'planta-4'],
      completed: true,
    })
    finishRouteProgress(1)
    expect(loadActiveRouteProgress()).toBeNull()
    mockFetchRouteList.mockResolvedValue([route()])

    render(
      <MemoryRouter initialEntries={['/rutas']}>
        <Routes>
          <Route path="/rutas" element={<RoutesList />} />
          <Route path="/mapa" element={<p>Mapa reiniciado</p>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Completada')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Volver a realizar la ruta' }))
    expect(screen.getByText('Mapa reiniciado')).toBeInTheDocument()
    expect(loadRouteProgress(1)?.completed).toBe(false)
    expect(loadRouteProgress(1)?.discoveredStopIds).toEqual([])
  })

  it('NM-20: coloca primera y con etiqueta «En curso» la ruta a la que se está yendo o haciéndose', async () => {
    const routes = [
      route({ id: 1, name: 'Azahar y sombra del Carmen' }),
      route({ id: 2, name: 'Monumentos del casco antiguo', theme: 'cultural', shape: 'lineal', stopsCount: 5 }),
      route({ id: 3, name: 'Jardines del Turia' }),
    ]
    mockFetchRouteList.mockResolvedValue(routes)

    // Caso 1: yendo hacia la ruta 2 («Ir a la ruta»).
    setApproachingRouteId(2)
    const firstRender = renderWithProviders(<RoutesList />, { route: '/rutas' })
    const list = await screen.findByRole('list', { name: 'Rutas' })
    const cards = Array.from(list.children) as HTMLElement[]
    expect(cards[0]).toHaveTextContent('Monumentos del casco antiguo')
    expect(within(cards[0]!).getByText('En curso')).toBeInTheDocument()
    expect(within(cards[1]!).queryByText('En curso')).toBeNull()
    firstRender.unmount()

    // Caso 2: haciendo la ruta 2 (progreso activo).
    window.localStorage.clear()
    startRouteProgress(2)
    renderWithProviders(<RoutesList />, { route: '/rutas' })
    const listActive = await screen.findByRole('list', { name: 'Rutas' })
    const cardsActive = Array.from(listActive.children) as HTMLElement[]
    expect(cardsActive[0]).toHaveTextContent('Monumentos del casco antiguo')
    expect(within(cardsActive[0]!).getByText('En curso')).toBeInTheDocument()
    expect(cardsActive[1]).toHaveTextContent('Azahar y sombra del Carmen')
    expect(cardsActive[2]).toHaveTextContent('Jardines del Turia')
  })
})
