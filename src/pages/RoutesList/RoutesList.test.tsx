import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
    fetchRouteDetail: vi.fn(),
  }
})

vi.mock('../../services/ficha', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/ficha')>()
  return {
    ...actual,
    getAllSpeciesList: vi.fn(),
    getFloweringSpecies: vi.fn(),
    getSpeciesDetail: vi.fn(),
  }
})

import { getAllSpeciesList, getFloweringSpecies, getSpeciesDetail } from '../../services/ficha'
import { fetchRouteDetail, fetchRouteList } from '../../services/routes'

const mockFetchRouteList = vi.mocked(fetchRouteList)
const mockFetchRouteDetail = vi.mocked(fetchRouteDetail)
const mockGetAllSpeciesList = vi.mocked(getAllSpeciesList)
const mockGetFloweringSpecies = vi.mocked(getFloweringSpecies)
const mockGetSpeciesDetail = vi.mocked(getSpeciesDetail)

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

beforeEach(() => {
  vi.clearAllMocks()
  mockGetAllSpeciesList.mockResolvedValue([])
  mockGetFloweringSpecies.mockResolvedValue([])
  mockFetchRouteDetail.mockRejectedValue(new Error('not found'))
  mockGetSpeciesDetail.mockRejectedValue(new Error('not found'))
})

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

  it('pinta imagen de borde izquierdo a altura completa en colecciones y rutas (con difuminado derecho) y cae al icono si falla la carga', async () => {
    const baseRoute = route({ id: 1, name: 'Paseo con foto' })
    mockGetAllSpeciesList.mockResolvedValueOnce([
      {
        id: 1,
        scientificName: 'Phoenix canariensis',
        names: [],
        content: null,
        profile: null,
        enrichment: null,
        image: { url: 'https://example.test/palmera.jpg', sourceUrl: '', author: '', license: '', licenseUrl: '', attribution: '' },
      },
    ])
    mockFetchRouteList.mockResolvedValue([baseRoute])
    mockFetchRouteDetail.mockResolvedValueOnce({
      ...baseRoute,
      stops: [{ kind: 'planta', id: 101, name: 'Palmera', latitude: 39.47, longitude: -0.37, speciesId: 1 }],
      path: [],
    })
    mockGetSpeciesDetail.mockResolvedValueOnce({
      id: 1,
      scientificName: 'Phoenix canariensis',
      names: [],
      content: null,
      profile: null,
      enrichment: null,
      image: { url: 'https://example.test/palmera.jpg', sourceUrl: '', author: '', license: '', licenseUrl: '', attribution: '' },
      locations: { total: 0, returned: 0, nextAfterId: null, items: [] },
    })

    const { container } = renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })
    const routeCard = await screen.findByRole('button', { name: 'Paseo con foto' })
    const routeMedia = routeCard.querySelector('[data-card-media="route"]') as HTMLElement
    expect(routeMedia).toHaveClass('self-stretch', 'rounded-l-card', 'route-card-media', 'bg-catalog-soft', 'text-catalog-dark')

    await waitFor(() => expect(routeMedia.querySelector('img')).not.toBeNull())
    const routeImg = routeMedia.querySelector('img') as HTMLImageElement
    expect(routeImg).toHaveClass('h-full', 'w-full', 'object-cover')

    const carousel = screen.getByTestId('routes-collections-carousel')
    const collectionMedia = carousel.querySelector('[data-card-media="collection"]') as HTMLElement
    expect(collectionMedia).toHaveClass('self-stretch', 'rounded-l-card')
    expect(collectionMedia).not.toHaveClass('route-card-media')
    expect(collectionMedia.querySelector('img')).toHaveClass('h-full', 'w-full', 'object-cover')

    // Fallback determinista al fallar la carga de la imagen -> icono placeholder exacto sin <img> roto
    fireEvent.error(routeImg)
    await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(0))
    expect(routeMedia.querySelector('svg')).not.toBeNull()
  })

  it('prioriza la foto de la primera parada planta en el orden guardado de la ruta', async () => {
    const mixta = route({ id: 12, name: 'Historia y flora', theme: 'mixta' })
    mockGetAllSpeciesList.mockResolvedValueOnce([
      {
        id: 7,
        scientificName: 'Citrus aurantium',
        names: [],
        content: null,
        profile: null,
        enrichment: null,
        image: { url: 'https://example.test/pool-naranjo.jpg', sourceUrl: '', author: '', license: '', licenseUrl: '', attribution: '' },
      },
    ])
    mockFetchRouteList.mockResolvedValue([mixta])
    mockFetchRouteDetail.mockResolvedValueOnce({
      ...mixta,
      stops: [
        { kind: 'poi', id: 1, name: 'Museo', latitude: 39.47, longitude: -0.37, speciesId: null },
        { kind: 'planta', id: 2, name: 'Almez', latitude: 39.471, longitude: -0.371, speciesId: 14 },
        { kind: 'planta', id: 3, name: 'Olivo', latitude: 39.472, longitude: -0.372, speciesId: 99 },
      ],
      path: [],
    })
    mockGetSpeciesDetail.mockImplementation(async (speciesId) => ({
      id: speciesId,
      scientificName: speciesId === 14 ? 'Celtis australis' : 'Olea europaea',
      names: [],
      content: null,
      profile: null,
      enrichment: null,
      image: {
        url: speciesId === 14 ? 'https://example.test/almez-14.jpg' : 'https://example.test/olivo-99.jpg',
        sourceUrl: '',
        author: '',
        license: '',
        licenseUrl: '',
        attribution: '',
      },
      locations: { total: 0, returned: 0, nextAfterId: null, items: [] },
    }))

    renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })
    const card = await screen.findByRole('button', { name: 'Historia y flora' })
    await waitFor(() => {
      expect(card.querySelector('img')).toHaveAttribute('src', 'https://example.test/almez-14.jpg')
    })

    expect(mockFetchRouteDetail).toHaveBeenCalledTimes(1)
    expect(mockFetchRouteDetail).toHaveBeenCalledWith(12, expect.any(AbortSignal))
    expect(mockGetSpeciesDetail).toHaveBeenCalledTimes(1)
    expect(mockGetSpeciesDetail).toHaveBeenCalledWith(14, 'es')
    expect(mockGetSpeciesDetail).not.toHaveBeenCalledWith(99, expect.anything())
  })

  it('usa imagen aleatoria estable de la BD en rutas solo POI incluso en mes sin floración y cae al icono placeholder si no hay foto disponible', async () => {
    const monthSpy = vi.spyOn(Date.prototype, 'getMonth').mockReturnValue(11)
    try {
      const culturalRoute = route({ id: 2, name: 'Solo POIs cultural', theme: 'cultural' })
      const sponsorPoiRoute = route({ id: 3, name: 'Sponsor solo POIs', theme: 'sponsor' })
      mockGetFloweringSpecies.mockResolvedValue([])
      mockGetAllSpeciesList.mockResolvedValue([
        {
          id: 10,
          scientificName: 'Especie A',
          names: [],
          content: null,
          profile: null,
          enrichment: null,
          image: { url: 'https://example.test/pool-a.jpg', sourceUrl: '', author: '', license: '', licenseUrl: '', attribution: '' },
        },
        {
          id: 101,
          scientificName: 'Especie A duplicada',
          names: [],
          content: null,
          profile: null,
          enrichment: null,
          image: { url: 'https://example.test/pool-a.jpg', sourceUrl: '', author: '', license: '', licenseUrl: '', attribution: '' },
        },
        {
          id: 11,
          scientificName: 'Especie B',
          names: [],
          content: null,
          profile: null,
          enrichment: null,
          image: { url: 'https://example.test/pool-b.jpg', sourceUrl: '', author: '', license: '', licenseUrl: '', attribution: '' },
        },
      ])
      mockFetchRouteList.mockResolvedValue([culturalRoute, sponsorPoiRoute])
      mockFetchRouteDetail.mockResolvedValue({
        ...sponsorPoiRoute,
        stops: [{ kind: 'poi', id: 5, name: 'Patio', latitude: 39.47, longitude: -0.37, speciesId: null }],
        path: [],
      })

      const firstRender = renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })
      const culturalCard1 = await screen.findByRole('button', { name: 'Solo POIs cultural' })
      const sponsorCard1 = screen.getByRole('button', { name: 'Sponsor solo POIs' })
      const carousel1 = screen.getByTestId('routes-collections-carousel')
      await waitFor(() => {
        expect(culturalCard1.querySelector('img')).not.toBeNull()
        expect(sponsorCard1.querySelector('img')).not.toBeNull()
        expect(carousel1.querySelector('img')).not.toBeNull()
      })
      const culturalSrc1 = culturalCard1.querySelector('img')!.getAttribute('src')
      const sponsorSrc1 = sponsorCard1.querySelector('img')!.getAttribute('src')
      expect(mockGetFloweringSpecies).not.toHaveBeenCalled()
      expect(mockGetAllSpeciesList).toHaveBeenCalledWith('es')
      expect(mockFetchRouteDetail).not.toHaveBeenCalledWith(2, expect.anything())
      expect(mockGetSpeciesDetail).not.toHaveBeenCalled()
      firstRender.unmount()

      const secondRender = renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })
      const culturalCard2 = await screen.findByRole('button', { name: 'Solo POIs cultural' })
      const sponsorCard2 = screen.getByRole('button', { name: 'Sponsor solo POIs' })
      await waitFor(() => {
        expect(culturalCard2.querySelector('img')).toHaveAttribute('src', culturalSrc1!)
        expect(sponsorCard2.querySelector('img')).toHaveAttribute('src', sponsorSrc1!)
      })
      secondRender.unmount()

      // Sin imágenes disponibles -> placeholder ThemeThumbIcon exacto
      mockGetAllSpeciesList.mockResolvedValue([])
      renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })
      const noPhotoCard = await screen.findByRole('button', { name: 'Solo POIs cultural' })
      const mediaBox = noPhotoCard.querySelector('[data-card-media="route"]') as HTMLElement
      expect(mediaBox).toHaveClass('bg-catalog-soft', 'text-catalog-dark')
      expect(mediaBox.querySelector('img')).toBeNull()
      expect(mediaBox.querySelector('svg')).not.toBeNull()
    } finally {
      monthSpy.mockRestore()
    }
  })

  it('muestra colecciones en carrusel horizontal con scroll snap y maneja textos largos sin layout shift ni roturas', async () => {
    const longName = 'Itinerario botánico por los jardines históricos del Túria y alamedas centenarias de València capital'
    let resolveRoutes!: (value: RouteSummary[]) => void
    mockFetchRouteList.mockReturnValueOnce(new Promise<RouteSummary[]>((resolve) => {
      resolveRoutes = resolve
    }))

    renderWithProviders(<RoutesList />, { route: '/rutas', user: TEST_TEACHER })
    const skeleton = screen.getByTestId('routes-loading-skeleton')
    const skeletonCollection = skeleton.children[1]!.firstElementChild as HTMLElement
    const skeletonCard = skeleton.children[2]!.firstElementChild as HTMLElement
    expect(skeletonCollection).toHaveClass('h-20', 'w-48', 'shrink-0')
    expect(skeletonCard).toHaveClass('h-36')

    resolveRoutes([
      route({
        id: 10,
        name: longName,
        description: 'Descripción extensa de prueba para comprobar el recorte limpio en dos líneas sin deformar la tarjeta.',
        stopsCount: 128,
        distanceMeters: 14500,
      }),
    ])
    const card = await screen.findByRole('button', { name: longName })
    expect(card).toHaveClass('min-h-36', 'route-pressable', 'route-card-hover')
    expect(card.querySelector('.tabular-nums')).not.toBeNull()

    const carousel = screen.getByTestId('routes-collections-carousel')
    expect(carousel).toHaveClass('route-carousel')
    expect(carousel).not.toHaveClass('grid-cols-2')
    const collectionButtons = within(carousel).getAllByRole('button')
    expect(collectionButtons.length).toBeGreaterThanOrEqual(2)
    for (const btn of collectionButtons) {
      expect(btn).toHaveClass('route-carousel__item', 'h-20', 'w-48', 'shrink-0', 'focus-visible:ring-2')
    }
  })
})
