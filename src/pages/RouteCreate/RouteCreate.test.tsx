import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../../context/AppContext';
import { AuthProvider } from '../../context/AuthContext';
import { TEST_TEACHER } from '../../test/renderWithProviders';
import { fetchNearbyTrees } from '../../services/nearby';
import { fetchNearbyPois } from '../../services/pois';
import { createRoute, fetchRouteDetail } from '../../services/routes';
import type { RouteDetail as RouteDetailData } from '../../services/routes';
import { fetchSponsors } from '../../services/sponsors';
import { RouteDetail } from '../RouteDetail/RouteDetail';
import { RouteCreate } from './RouteCreate';

vi.mock('../../services/pois', () => ({ fetchNearbyPois: vi.fn() }));
vi.mock('../../services/nearby', () => ({ fetchNearbyTrees: vi.fn() }));
vi.mock('../../services/sponsors', () => ({ fetchSponsors: vi.fn() }));
vi.mock('../../services/routes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/routes')>();
  return {
    ...actual,
    createRoute: vi.fn(),
    fetchRouteDetail: vi.fn(),
    fetchRouteAccess: vi.fn().mockRejectedValue(new Error('no access')),
  };
});

// Leaflet simulado (como en RouteDetail.test.tsx) para no exigir canvas real en jsdom.
vi.mock('leaflet', () => {
  const map = { on: vi.fn(), off: vi.fn(), remove: vi.fn(), setView: vi.fn(), fitBounds: vi.fn() };
  const chain = {
    addTo: vi.fn(function (this: unknown) { return this; }),
    on: vi.fn(),
    bindTooltip: vi.fn(function (this: unknown) { return this; }),
    remove: vi.fn(),
  };
  return {
    default: {
      map: vi.fn(() => map),
      tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
      polyline: vi.fn(() => chain),
      layerGroup: vi.fn(() => chain),
      marker: vi.fn(() => chain),
      divIcon: vi.fn(() => ({})),
      latLngBounds: vi.fn(() => ({ pad: () => ({}) })),
    },
  };
});

const mockPois = vi.mocked(fetchNearbyPois);
const mockTrees = vi.mocked(fetchNearbyTrees);
const mockSponsors = vi.mocked(fetchSponsors);
const mockCreateRoute = vi.mocked(createRoute);
const mockFetchRouteDetail = vi.mocked(fetchRouteDetail);

function renderCreate(initialEntry = '/rutas/nueva') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AppProvider>
        <AuthProvider initialUser={TEST_TEACHER}>
          <Routes>
            <Route path="/rutas/nueva" element={<RouteCreate />} />
            <Route path="/rutas/:id" element={<RouteDetail />} />
          </Routes>
        </AuthProvider>
      </AppProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPois.mockResolvedValue([
    { id: 13, name: 'Torres de Serranos', category: 'monumento', latitude: 39.4792, longitude: -0.3762, distance: 400, source: 'VLC' },
    { id: 223, name: 'Palau de la Música', category: 'edificio', latitude: 39.4661, longitude: -0.3605, distance: 700, source: 'VLC' },
  ]);
  mockTrees.mockResolvedValue({
    center: { latitude: 39.4699, longitude: -0.3763 },
    radius: 1500,
    returned: 2,
    total: 2,
    limit: 1000,
    language: 'es',
    cached: false,
    trees: [
      { id: 101, speciesId: 12, displayName: 'Naranjo amargo', scientificName: 'Citrus aurantium', commonName: 'Naranjo amargo', latitude: 39.4685, longitude: -0.3642, distance: 350 },
      { id: 102, speciesId: 15, displayName: 'Jacaranda', scientificName: 'Jacaranda mimosifolia', commonName: 'Jacaranda', latitude: 39.4702, longitude: -0.3698, distance: 520 },
    ],
  });
  mockSponsors.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
});

describe('RouteCreate', () => {
  it('PA (a): bloquea Guardar vacía y con solo nombre, habilita con nombre + 2 puntos y rebloquea al quitar uno', async () => {
    const user = userEvent.setup();
    renderCreate();

    const saveBtn = screen.getByRole('button', { name: 'Guardar ruta' });
    expect(saveBtn).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Ponle un nombre a la ruta para poder guardarla.');

    await user.type(screen.getByLabelText('Nombre de la ruta'), 'Paseo de prueba');
    expect(saveBtn).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Añade inicio y fin: la ruta necesita al menos 2 puntos.');

    await user.click(screen.getByRole('button', { name: 'Elegir inicio' }));
    await user.click(await screen.findByRole('button', { name: /Torres de Serranos/ }));
    expect(saveBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Elegir fin' }));
    await user.click(await screen.findByRole('button', { name: /Palau de la Música/ }));
    expect(saveBtn).toBeEnabled();
    expect(screen.queryByRole('status')).toBeNull();

    // Al eliminar uno de los 2 puntos vuelve a bloquearse.
    await user.click(screen.getByRole('button', { name: 'Quitar Fin' }));
    expect(saveBtn).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Añade inicio y fin: la ruta necesita al menos 2 puntos.');
  });

  it('PA (b): diferencia inicio/fin, reordena por drag y botones, renumera al quitar y persiste orden al reabrir', async () => {
    const user = userEvent.setup();
    const savedDetail: RouteDetailData = {
      id: 42,
      name: 'Del río al Palau',
      theme: 'mixta',
      shape: 'lineal',
      lengthCategory: 'corta',
      distanceMeters: 1650,
      durationSeconds: 1320,
      start: { latitude: 39.4792, longitude: -0.3762 },
      description: 'Ruta personal con 3 puntos.',
      stopsCount: 3,
      userId: TEST_TEACHER.id,
      origin: 'Usuario',
      stops: [
        { kind: 'poi', id: 13, name: 'Torres de Serranos', latitude: 39.4792, longitude: -0.3762, speciesId: null },
        { kind: 'planta', id: 101, name: 'Naranjo amargo', latitude: 39.4685, longitude: -0.3642, speciesId: 12 },
        { kind: 'poi', id: 223, name: 'Palau de la Música', latitude: 39.4661, longitude: -0.3605, speciesId: null },
      ],
      path: [
        { latitude: 39.4792, longitude: -0.3762 },
        { latitude: 39.4685, longitude: -0.3642 },
        { latitude: 39.4661, longitude: -0.3605 },
      ],
    };
    mockCreateRoute.mockResolvedValue(savedDetail);
    mockFetchRouteDetail.mockResolvedValue(savedDetail);

    const view = renderCreate();

    await user.type(screen.getByLabelText('Nombre de la ruta'), 'Del río al Palau');

    const startSlot = screen.getByTestId('route-start-slot');
    const endSlot = screen.getByTestId('route-end-slot');
    expect(startSlot).toHaveTextContent('Inicio');
    expect(endSlot).toHaveTextContent('Fin');

    await user.click(within(startSlot).getByRole('button', { name: 'Elegir inicio' }));
    await user.click(await screen.findByRole('button', { name: /Torres de Serranos/ }));
    expect(startSlot).toHaveTextContent('Torres de Serranos');

    await user.click(within(endSlot).getByRole('button', { name: 'Elegir fin' }));
    await user.click(await screen.findByRole('button', { name: /Palau de la Música/ }));
    expect(endSlot).toHaveTextContent('Palau de la Música');

    // Añadir Naranjo amargo y Jacaranda como paradas intermedias
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await screen.findByRole('button', { name: /Naranjo amargo/ }));

    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.type(screen.getByLabelText('Buscar lugar o planta'), 'jacaranda');
    await user.click(await screen.findByRole('button', { name: /Jacaranda/ }));

    const stopsRegion = screen.getByRole('region', { name: 'Paradas del recorrido' });
    let items = within(stopsRegion).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('1Naranjo amargo');
    expect(items[1]).toHaveTextContent('2Jacaranda');

    // Arrastrar Jacaranda (índice 1) por encima de Naranjo amargo (índice 0) mediante Pointer Events
    items[0]!.getBoundingClientRect = () => ({ top: 0, bottom: 40, height: 40, left: 0, right: 300, width: 300, x: 0, y: 0, toJSON: () => ({}) });
    items[1]!.getBoundingClientRect = () => ({ top: 40, bottom: 80, height: 40, left: 0, right: 300, width: 300, x: 0, y: 40, toJSON: () => ({}) });
    const dragHandle = screen.getByRole('button', { name: 'Arrastrar Jacaranda' });
    fireEvent.pointerDown(dragHandle, { pointerId: 1, clientY: 60 });
    fireEvent.pointerMove(dragHandle, { pointerId: 1, clientY: 10 });
    fireEvent.pointerUp(dragHandle, { pointerId: 1, clientY: 10 });

    items = within(stopsRegion).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('1Jacaranda');
    expect(items[1]).toHaveTextContent('2Naranjo amargo');

    // También comprobar reordenación accesible con botón Subir (vuelve Naranjo arriba y Jacaranda abajo)
    await user.click(screen.getByRole('button', { name: 'Subir Naranjo amargo' }));
    items = within(stopsRegion).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('1Naranjo amargo');
    expect(items[1]).toHaveTextContent('2Jacaranda');

    // Volver a subir Jacaranda y luego eliminar Jacaranda -> Naranjo renumera a 1
    await user.click(screen.getByRole('button', { name: 'Subir Jacaranda' }));
    await user.click(screen.getByRole('button', { name: 'Quitar parada Jacaranda' }));
    items = within(stopsRegion).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('1Naranjo amargo');

    await user.click(screen.getByRole('button', { name: 'Guardar ruta' }));
    await waitFor(() => expect(mockCreateRoute).toHaveBeenCalledTimes(1));
    expect(mockCreateRoute).toHaveBeenCalledWith({
      name: 'Del río al Palau',
      theme: 'mixta',
      description: 'Ruta personal con 3 puntos.',
      stops: [
        expect.objectContaining({ id: 13, name: 'Torres de Serranos' }),
        expect.objectContaining({ id: 101, name: 'Naranjo amargo' }),
        expect.objectContaining({ id: 223, name: 'Palau de la Música' }),
      ],
    });

    // Navegó a la ficha /rutas/42 con el orden exacto
    expect(await screen.findByRole('heading', { name: 'Del río al Palau' })).toBeInTheDocument();

    // Simular cierre y reapertura de la app cargando /rutas/42 desde el backend
    view.unmount();
    render(
      <MemoryRouter initialEntries={['/rutas/42']}>
        <AppProvider>
          <AuthProvider initialUser={TEST_TEACHER}>
            <Routes>
              <Route path="/rutas/:id" element={<RouteDetail />} />
            </Routes>
          </AuthProvider>
        </AppProvider>
      </MemoryRouter>,
    );
    const reopenedStops = within(await screen.findByRole('region', { name: 'Paradas del recorrido' })).getAllByRole('listitem');
    expect(reopenedStops.map((el) => el.textContent)).toEqual([
      expect.stringContaining('Torres de Serranos'),
      expect.stringContaining('Naranjo amargo'),
      expect.stringContaining('Palau de la Música'),
    ]);
  });

  it('mapea errores 409, 401, 502 y sin conexión sin perder el borrador', async () => {
    const user = userEvent.setup();
    renderCreate();

    await user.type(screen.getByLabelText('Nombre de la ruta'), 'Duplicada');
    await user.click(screen.getByRole('button', { name: 'Elegir inicio' }));
    await user.click(await screen.findByRole('button', { name: /Torres de Serranos/ }));
    await user.click(screen.getByRole('button', { name: 'Elegir fin' }));
    await user.click(await screen.findByRole('button', { name: /Palau de la Música/ }));

    mockCreateRoute.mockRejectedValueOnce(Object.assign(new Error('Ya existe'), { status: 409 }));
    await user.click(screen.getByRole('button', { name: 'Guardar ruta' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe una ruta con ese nombre.');

    mockCreateRoute.mockRejectedValueOnce(Object.assign(new Error('401'), { status: 401 }));
    await user.click(screen.getByRole('button', { name: 'Guardar ruta' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tu sesión ha caducado: vuelve a iniciar sesión.');

    mockCreateRoute.mockRejectedValueOnce(Object.assign(new Error('502'), { status: 502 }));
    await user.click(screen.getByRole('button', { name: 'Guardar ruta' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido calcular el recorrido. Inténtalo de nuevo.');

    mockCreateRoute.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await user.click(screen.getByRole('button', { name: 'Guardar ruta' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión: la ruta no se ha guardado.');
  });
});
