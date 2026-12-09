import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, TEST_TEACHER } from '../../test/renderWithProviders'
import { savedRoute } from '../../test/routeOfflineFixtures'
import { createMemoryRouteStore, notifyRouteDownloads, setOfflineRouteStore } from '../../services/offlineRouteStorage'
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

afterEach(() => setOfflineRouteStore())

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
    const recommended = screen.getByRole('region', { name: 'Recomendadas' })
    expect(screen.getByText('Monumentos del casco antiguo')).toBeInTheDocument()
    expect(within(recommended).getByText('Botánica')).toBeInTheDocument()
    expect(within(recommended).getByText('Cultural')).toBeInTheDocument()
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

  it('separa Mis rutas y Recomendadas y ofrece CTA Nueva ruta', async () => {
    const user = userEvent.setup()
    mockFetchRouteList.mockResolvedValue([
      route({ id: 10, name: 'Mi paseo', userId: TEST_TEACHER.id, origin: 'Usuario', shape: 'lineal' }),
      route({ id: 1, name: 'Ruta recomendada', userId: 1, origin: 'Predeterminado' }),
      route({ id: 99, name: 'Ruta ajena', userId: 999, origin: 'Usuario' }),
    ])

    render(
      <MemoryRouter initialEntries={['/rutas']}>
        <Routes>
          <Route path="/rutas" element={<RoutesList />} />
          <Route path="/rutas/nueva" element={<p>Pantalla nueva ruta</p>} />
        </Routes>
      </MemoryRouter>,
    )

    // Con fallback (sin sesión) «Mis rutas» queda vacía y no muestra rutas ajenas;
    // probamos con sesión real de TEST_TEACHER usando renderWithProviders.
    expect(await screen.findByRole('region', { name: 'Recomendadas' })).toHaveTextContent('Ruta recomendada')
    expect(screen.queryByText('Ruta ajena')).toBeNull()
    expect(screen.getByText('Aún no has creado ninguna ruta.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Nueva ruta' }))
    expect(screen.getByText('Pantalla nueva ruta')).toBeInTheDocument()
  })

  it('muestra las rutas propias del usuario autenticado en Mis rutas', async () => {
    mockFetchRouteList.mockResolvedValue([
      route({ id: 10, name: 'Mi paseo', userId: TEST_TEACHER.id, origin: 'Usuario', shape: 'lineal' }),
      route({ id: 1, name: 'Ruta recomendada', userId: 1, origin: 'Predeterminado' }),
    ])

    renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })

    const mineSection = await screen.findByRole('region', { name: 'Mis rutas' })
    const recommendedSection = screen.getByRole('region', { name: 'Recomendadas' })
    expect(within(mineSection).getByText('Mi paseo')).toBeInTheDocument()
    expect(within(mineSection).queryByText('Ruta recomendada')).toBeNull()
    expect(within(recommendedSection).getByText('Ruta recomendada')).toBeInTheDocument()
    expect(within(recommendedSection).queryByText('Mi paseo')).toBeNull()
  })

  it('filtra por chips, colecciones, botón Filtrar y pagina con Ver más', async () => {
    const user = userEvent.setup()
    mockFetchRouteList.mockResolvedValue([
      route({ id: 1, name: 'Corta botánica', theme: 'botanica', lengthCategory: 'corta' }),
      route({ id: 2, name: 'Larga cultural', theme: 'cultural', lengthCategory: 'larga' }),
      route({ id: 3, name: 'Ruta 3', theme: 'mixta', lengthCategory: 'media' }),
      route({ id: 4, name: 'Ruta 4', theme: 'botanica', lengthCategory: 'corta' }),
      route({ id: 5, name: 'Ruta 5', theme: 'botanica', lengthCategory: 'corta' }),
      route({ id: 6, name: 'Ruta 6', theme: 'botanica', lengthCategory: 'corta' }),
      route({ id: 7, name: 'Ruta 7 extra', theme: 'cultural', lengthCategory: 'larga' }),
    ])

    renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })

    expect(await screen.findByText('Colecciones')).toBeInTheDocument()
    expect(screen.getByText('Corta botánica')).toBeInTheDocument()
    expect(screen.queryByText('Ruta 7 extra')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Ver más' }))
    expect(screen.getByText('Ruta 7 extra')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Largas' }))
    expect(screen.getByText('Larga cultural')).toBeInTheDocument()
    expect(screen.queryByText('Corta botánica')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Todo' }))
    await user.click(screen.getByRole('button', { name: 'Filtrar' }))
    await user.click(screen.getByRole('button', { name: 'Cultural' }))
    expect(screen.getByText('Larga cultural')).toBeInTheDocument()
    expect(screen.queryByText('Corta botánica')).toBeNull()
  })

  it('usa fondo claro, tarjetas blancas y acentos turquesa sin verde dehesa', async () => {
    const user = userEvent.setup()
    mockFetchRouteList.mockResolvedValue([
      route({ id: 1, name: 'Paseo turquesa', theme: 'botanica', lengthCategory: 'corta' }),
    ])

    const { container } = renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })
    await screen.findByText('Paseo turquesa')

    const pageRoot = container.firstElementChild as HTMLElement
    expect(pageRoot).toHaveClass('bg-surface', 'text-ink')
    expect(pageRoot).not.toHaveClass('route-page-bg')

    const cta = screen.getByRole('link', { name: 'Nueva ruta' })
    expect(cta).toHaveClass('bg-catalog-teal', 'text-on-accent')

    const routeCard = screen.getByRole('button', { name: 'Paseo turquesa' })
    expect(routeCard).toHaveClass('bg-surface', 'shadow-catalog-card')
    expect(routeCard).not.toHaveClass('route-card-bg')

    const allChip = screen.getByRole('button', { name: 'Todo' })
    const shortChip = screen.getByRole('button', { name: 'Cortitas' })
    expect(allChip).toHaveClass('bg-catalog-teal', 'text-on-accent')
    expect(shortChip).toHaveClass('border-catalog-line', 'bg-surface', 'text-catalog-dark')

    await user.click(shortChip)
    expect(shortChip).toHaveClass('bg-catalog-teal', 'text-on-accent')

    expect(container.querySelector('.bg-accent, .text-accent, .bg-accent-soft')).toBeNull()
  })

  it('reserva altura con placeholders al cargar y mantiene descargas al final sin solape con la barra inferior', async () => {
    let resolveRoutes!: (value: RouteSummary[]) => void
    mockFetchRouteList.mockReturnValueOnce(new Promise<RouteSummary[]>((resolve) => {
      resolveRoutes = resolve
    }))

    renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })

    const main = screen.getByTestId('routes-main')
    const skeleton = screen.getByTestId('routes-loading-skeleton')
    const downloads = screen.getByTestId('routes-downloads-section')
    expect(main).toHaveClass('min-h-[60vh]')
    expect(skeleton.children.length).toBe(3)
    expect(Boolean(main.compareDocumentPosition(downloads) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
    expect(downloads).toHaveClass('pb-[calc(7rem+env(safe-area-inset-bottom))]')

    resolveRoutes([route({ id: 1, name: 'Ruta estable' })])
    expect(await screen.findByText('Ruta estable')).toBeInTheDocument()
    expect(screen.queryByTestId('routes-loading-skeleton')).toBeNull()
    expect(Boolean(main.compareDocumentPosition(downloads) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
    expect(downloads).toHaveClass('pb-[calc(7rem+env(safe-area-inset-bottom))]')
  })

  it('en estado de error mantiene el bloque de descargas debajo del contenedor principal con espacio inferior', async () => {
    mockFetchRouteList.mockRejectedValueOnce(new Error('GET /routes → 500'))
    renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    const main = screen.getByTestId('routes-main')
    const downloads = screen.getByTestId('routes-downloads-section')
    expect(Boolean(main.compareDocumentPosition(downloads) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
    expect(downloads).toHaveClass('pb-[calc(7rem+env(safe-area-inset-bottom))]')
  })
})
