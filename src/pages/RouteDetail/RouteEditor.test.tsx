import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProvider } from '../../context/AppContext'
import { fetchNearbyTrees } from '../../services/nearby'
import { fetchSponsors } from '../../services/sponsors'
import { removeRoute, saveRoute } from '../../services/routes'
import type { RouteDetail, RouteDetail as RouteDetailData } from '../../services/routes'
import { RouteEditor } from './RouteEditor'

vi.mock('../../services/nearby', () => ({ fetchNearbyTrees: vi.fn() }))
vi.mock('../../services/sponsors', () => ({ fetchSponsors: vi.fn() }))
vi.mock('../../services/routes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/routes')>()
  return { ...actual, saveRoute: vi.fn(), removeRoute: vi.fn() }
})
vi.mock('./RouteMap', () => ({
  RouteMap: ({ route }: { route: RouteDetail }) => (
    <div data-testid="preview" data-path={route.path.length} data-stops={route.stopsCount} />
  ),
}))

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

function renderEditor() {
  const onSaved = vi.fn()
  const onDeleted = vi.fn()
  const onCancel = vi.fn()
  const view = render(
    <AppProvider>
      <RouteEditor route={route} onSaved={onSaved} onDeleted={onDeleted} onCancel={onCancel} />
    </AppProvider>,
  )
  return { ...view, onSaved, onDeleted, onCancel }
}

describe('RouteEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockNearby.mockResolvedValue({
      center: route.start, radius: 2000, returned: 2, total: 2, limit: 200, language: 'es',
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
    expect(await screen.findByRole('button', { name: /^Olivo/ })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /^Olivo/ }))
    expect(await screen.findByRole('button', { name: 'Añadir parada' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }))
    expect(screen.queryByRole('button', { name: /^Olivo/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Pino/ })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /Quitar parada Naranjo/ }))
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }))
    expect(screen.queryByRole('button', { name: /^Olivo/ })).toBeNull()
    // Ancla fija: la búsqueda sigue centrada en route.start, no en la nueva 1ª parada.
    expect(mockNearby).toHaveBeenCalledTimes(1)
    expect(mockNearby).toHaveBeenCalledWith(expect.objectContaining({
      latitude: route.start.latitude, longitude: route.start.longitude,
    }))
  })

  it('valida nombre, descripción y paradas como el backend antes de guardar', async () => {
    const user = userEvent.setup()
    const { onSaved } = renderEditor()
    await user.clear(screen.getByLabelText('Nombre de la ruta'))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(screen.getByRole('alert')).toHaveTextContent('El nombre es obligatorio.')
    expect(mockSave).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Nombre de la ruta'), 'Mi ruta')
    await user.clear(screen.getByLabelText('Descripción'))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(screen.getByRole('alert')).toHaveTextContent('La descripción es obligatoria.')
    expect(mockSave).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('guarda con nombre/descripción recortados y notifica la ruta devuelta', async () => {
    const user = userEvent.setup()
    const { onSaved } = renderEditor()
    const updated = { ...route, name: 'Otra ruta' }
    mockSave.mockResolvedValue(updated)

    await user.clear(screen.getByLabelText('Nombre de la ruta'))
    await user.type(screen.getByLabelText('Nombre de la ruta'), '  Otra ruta  ')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(7, expect.objectContaining({
      name: 'Otra ruta', description: 'Una ruta propia.', theme: 'botanica',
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

  it('la vista previa usa las paradas actuales, no el path guardado', async () => {
    const user = userEvent.setup()
    renderEditor()
    const preview = screen.getByTestId('preview')
    expect(preview).toHaveAttribute('data-path', '2')
    expect(preview).toHaveAttribute('data-stops', '2')
    await user.click(screen.getByRole('button', { name: /Quitar parada Torre/ }))
    // Una sola parada: sin polilínea (no se reutiliza el path antiguo).
    expect(screen.getByTestId('preview')).toHaveAttribute('data-path', '0')
    expect(screen.getByTestId('preview')).toHaveAttribute('data-stops', '1')
  })
})
