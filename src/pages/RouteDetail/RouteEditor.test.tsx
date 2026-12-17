import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProvider } from '../../context/AppContext'
import { fetchNearbyTrees } from '../../services/nearby'
import { fetchNearbyPois } from '../../services/pois'
import { fetchSponsors } from '../../services/sponsors'
import { removeRoute, saveRoute } from '../../services/routes'
import type { RouteDetail, RouteDetail as RouteDetailData } from '../../services/routes'
import { RouteEditor } from './RouteEditor'

vi.mock('../../services/pois', () => ({ fetchNearbyPois: vi.fn() }))
vi.mock('../../services/nearby', () => ({ fetchNearbyTrees: vi.fn() }))
vi.mock('../../services/sponsors', () => ({ fetchSponsors: vi.fn(), SPONSORS_ENABLED: false }))
vi.mock('../../services/routes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/routes')>()
  return { ...actual, saveRoute: vi.fn(), removeRoute: vi.fn() }
})
vi.mock('./RouteMap', () => ({
  RouteMap: ({ route }: { route: RouteDetail }) => (
    <div data-testid="preview" data-path={route.path.length} data-stops={route.stopsCount} data-shape={route.shape} />
  ),
}))

const mockPois = vi.mocked(fetchNearbyPois)
const mockNearby = vi.mocked(fetchNearbyTrees)
const mockSponsors = vi.mocked(fetchSponsors)
const mockSave = vi.mocked(saveRoute)
const mockRemove = vi.mocked(removeRoute)

const tree = (id: number, name: string, latitude = 39.471, longitude = -0.376) => ({
  id, speciesId: id + 100, scientificName: null, commonName: name, displayName: name,
  latitude, longitude, distance: 100,
})

const route: RouteDetailData = {
  id: 7, name: 'Mi ruta', theme: 'botanica', shape: 'circular', lengthCategory: 'corta',
  distanceMeters: 1000, durationSeconds: 800, description: 'Una ruta propia.',
  start: { latitude: 39.47, longitude: -0.376 }, stopsCount: 2, userId: 2, origin: 'Usuario',
  stops: [
    { kind: 'planta', id: 11, name: 'Naranjo', latitude: 39.4705, longitude: -0.376, speciesId: 3 },
    { kind: 'poi', id: 22, name: 'Torre', latitude: 39.472, longitude: -0.376, speciesId: null },
  ],
  path: [
    { latitude: 39.47, longitude: -0.376 },
    { latitude: 39.4705, longitude: -0.376 },
    { latitude: 39.472, longitude: -0.376 },
  ],
}

function renderEditor(initial: RouteDetailData = route) {
  const onSaved = vi.fn()
  const onDeleted = vi.fn()
  const onCancel = vi.fn()
  const view = render(
    <AppProvider>
      <RouteEditor route={initial} onSaved={onSaved} onDeleted={onDeleted} onCancel={onCancel} />
    </AppProvider>,
  )
  return { ...view, onSaved, onDeleted, onCancel }
}

describe('RouteEditor (formulario compartido)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPois.mockResolvedValue([])
    mockNearby.mockResolvedValue({
      center: route.start, radius: 10000, returned: 2, total: 2, limit: 2000, language: 'es',
      trees: [tree(1, 'Olivo'), tree(2, 'Pino')],
    })
    mockSponsors.mockResolvedValue([])
    mockSave.mockImplementation(async (_id, changes) => ({ ...route, ...changes, stopsCount: changes.stops.length }))
    mockRemove.mockResolvedValue(undefined)
  })
  afterEach(cleanup)

  it('añade una candidata una sola vez y no recalcula al borrar la primera parada', async () => {
    const user = userEvent.setup()
    renderEditor()
    await user.click(await screen.findByRole('button', { name: 'Añadir parada' }))
    expect(screen.getByTestId('route-picker-sheet')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /^Olivo/ })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /^Olivo/ }))
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }))
    const picker = screen.getByTestId('route-picker-sheet')
    expect(within(picker).queryByRole('button', { name: /^Olivo/ })).toBeNull()
    expect(within(picker).getByRole('button', { name: /Pino/ })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cerrar lista' }))

    await user.click(screen.getByRole('button', { name: /Quitar parada Naranjo/ }))
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }))
    expect(within(screen.getByTestId('route-picker-sheet')).queryByRole('button', { name: /^Olivo/ })).toBeNull()
    expect(mockNearby).toHaveBeenCalledTimes(1)
    expect(mockNearby).toHaveBeenCalledWith(expect.objectContaining({
      latitude: route.start.latitude, longitude: route.start.longitude,
    }), expect.anything())
  })

  it('bloquea Guardar cambios cuando falta nombre o descripción y muestra aviso', async () => {
    const user = userEvent.setup()
    const { onSaved } = renderEditor()
    const saveBtn = screen.getByRole('button', { name: 'Guardar cambios' })

    await user.clear(screen.getByLabelText('Nombre de la ruta'))
    expect(saveBtn).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('El nombre es obligatorio.')
    expect(mockSave).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Nombre de la ruta'), 'Mi ruta')
    await user.clear(screen.getByLabelText('Descripción'))
    expect(saveBtn).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('La descripción es obligatoria.')
    expect(mockSave).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('guarda con nombre/descripción recortados, calcula el tema desde las paradas y no muestra selector Tema', async () => {
    const user = userEvent.setup()
    const { onSaved } = renderEditor()
    expect(screen.queryByLabelText('Tema')).toBeNull()
    const updated = { ...route, name: 'Otra ruta', theme: 'mixta' as const }
    mockSave.mockResolvedValue(updated)

    await user.clear(screen.getByLabelText('Nombre de la ruta'))
    await user.type(screen.getByLabelText('Nombre de la ruta'), '  Otra ruta  ')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(7, expect.objectContaining({
      name: 'Otra ruta', description: 'Una ruta propia.', theme: 'mixta', shape: 'circular',
    })))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated))
  })

  it('confirma el borrado en un diálogo nativo y llama a onDeleted (204)', async () => {
    const user = userEvent.setup()
    const { onDeleted } = renderEditor()
    await user.click(screen.getByRole('button', { name: /Eliminar ruta/ }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAttribute('aria-labelledby', 'delete-route-title')
    expect(dialog).toHaveProperty('open', true)
    await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
    await waitFor(() => expect(mockRemove).toHaveBeenCalledWith(7))
    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
  })

  it('Escape cierra el diálogo sin borrar', async () => {
    const user = userEvent.setup()
    const { onDeleted } = renderEditor()
    await user.click(screen.getByRole('button', { name: /Eliminar ruta/ }))
    const dialog = await screen.findByRole('dialog')
    dialog.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mockRemove).not.toHaveBeenCalled()
    expect(onDeleted).not.toHaveBeenCalled()
  })

  it('la vista previa cierra el bucle en circular, deja abierto en lineal y vacía con 1 parada', async () => {
    const user = userEvent.setup()
    renderEditor()
    const preview = screen.getByTestId('preview')
    // Ruta circular de 2 paradas -> 3 puntos en la polilínea (cierra al inicio)
    expect(preview).toHaveAttribute('data-path', '3')
    expect(preview).toHaveAttribute('data-stops', '2')
    expect(screen.getByText('Recorrido circular cerrado')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Quitar parada Torre/ }))
    expect(screen.getByTestId('preview')).toHaveAttribute('data-path', '0')
    expect(screen.getByTestId('preview')).toHaveAttribute('data-stops', '1')

    cleanup()
    renderEditor({ ...route, shape: 'lineal' })
    expect(screen.getByTestId('preview')).toHaveAttribute('data-path', '2')
    expect(screen.queryByText('Recorrido circular cerrado')).toBeNull()
  })

  it('permite cambiar shape entre Circular y Lineal en edición y lo envía en saveRoute', async () => {
    const user = userEvent.setup()
    const { onSaved } = renderEditor()

    expect(screen.getByRole('radio', { name: 'Circular' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('preview')).toHaveAttribute('data-shape', 'circular')
    expect(screen.getByTestId('preview')).toHaveAttribute('data-path', '3')

    await user.click(screen.getByRole('radio', { name: 'Lineal' }))
    expect(screen.getByRole('radio', { name: 'Lineal' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('preview')).toHaveAttribute('data-shape', 'lineal')
    expect(screen.getByTestId('preview')).toHaveAttribute('data-path', '2')
    expect(screen.queryByText('Recorrido circular cerrado')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(7, expect.objectContaining({ shape: 'lineal' })))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
  })
})
