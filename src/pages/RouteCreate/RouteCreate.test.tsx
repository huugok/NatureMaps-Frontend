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

const leafletMock = vi.hoisted(() => {
  const map = { on: vi.fn(), off: vi.fn(), remove: vi.fn(), setView: vi.fn(), fitBounds: vi.fn() };
  const chain = {
    addTo: vi.fn(function (this: unknown) { return this; }),
    on: vi.fn(),
    bindTooltip: vi.fn(function (this: unknown) { return this; }),
    remove: vi.fn(),
  };
  return {
    map,
    polyline: vi.fn(() => chain),
    chain,
  };
});

vi.mock('leaflet', () => ({
  default: {
    map: vi.fn(() => leafletMock.map),
    tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
    polyline: leafletMock.polyline,
    layerGroup: vi.fn(() => leafletMock.chain),
    marker: vi.fn(() => leafletMock.chain),
    divIcon: vi.fn(() => ({})),
    latLngBounds: vi.fn(() => ({ pad: () => ({}) })),
  },
}));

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
    radius: 10000,
    returned: 2,
    total: 2,
    limit: 2000,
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
  it('PA (a): sin selector de Tema, bloquea Guardar vacía/solo nombre, habilita con 2 puntos y rebloquea al quitar uno', async () => {
    const user = userEvent.setup();
    renderCreate();

    expect(screen.queryByLabelText('Tema')).toBeNull();

    const saveBtn = screen.getByRole('button', { name: 'Guardar ruta' });
    expect(saveBtn).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Ponle un nombre a la ruta para poder guardarla.');

    await user.type(screen.getByLabelText('Nombre de la ruta'), 'Paseo de prueba');
    expect(saveBtn).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Añade inicio y fin: la ruta necesita al menos 2 puntos.');

    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    const sheet = screen.getByTestId('route-picker-sheet');
    expect(within(sheet).queryByRole('textbox')).toBeNull();
    await user.click(await within(sheet).findByRole('button', { name: /Torres de Serranos/ }));
    expect(saveBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Palau de la Música/ }));
    expect(saveBtn).toBeEnabled();
    expect(screen.queryByRole('status')).toBeNull();

    // La preview dibuja la recta entre los 2 puntos en vivo sin cerrar bucle (lineal).
    await waitFor(() => expect(leafletMock.polyline).toHaveBeenCalledWith(
      [[39.4792, -0.3762], [39.4661, -0.3605]],
      expect.anything(),
    ));

    // Al eliminar uno de los 2 puntos vuelve a bloquearse.
    await user.click(screen.getByRole('button', { name: 'Quitar parada Palau de la Música' }));
    expect(saveBtn).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Añade inicio y fin: la ruta necesita al menos 2 puntos.');

    // Con 2 POI, el tema enviado al backend se calcula automáticamente como 'cultural'.
    const culturalRoute: RouteDetailData = {
      id: 99,
      name: 'Paseo de prueba',
      theme: 'cultural',
      shape: 'lineal',
      lengthCategory: 'corta',
      distanceMeters: 1500,
      durationSeconds: 1200,
      start: { latitude: 39.4792, longitude: -0.3762 },
      description: 'Ruta personal con 2 puntos.',
      stopsCount: 2,
      userId: TEST_TEACHER.id,
      origin: 'Usuario',
      stops: [
        { kind: 'poi', id: 13, name: 'Torres de Serranos', latitude: 39.4792, longitude: -0.3762, speciesId: null },
        { kind: 'poi', id: 223, name: 'Palau de la Música', latitude: 39.4661, longitude: -0.3605, speciesId: null },
      ],
      path: [{ latitude: 39.4792, longitude: -0.3762 }, { latitude: 39.4661, longitude: -0.3605 }],
    };
    mockCreateRoute.mockResolvedValueOnce(culturalRoute);
    mockFetchRouteDetail.mockResolvedValueOnce(culturalRoute);
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Palau de la Música/ }));
    await user.click(saveBtn);
    await waitFor(() => expect(mockCreateRoute).toHaveBeenCalledWith(expect.objectContaining({ theme: 'cultural' })));
    expect(await screen.findByRole('heading', { name: 'Paseo de prueba' })).toBeInTheDocument();
  });

  it('PA (b): diferencia Inicio/Fin, reordena por drag y botones, renumera al quitar y persiste orden al reabrir', async () => {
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

    // Añadir Inicio (Torres) y Fin (Palau) desde el panel inferior sin buscador
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Torres de Serranos/ }));
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Palau de la Música/ }));

    // Añadir Naranjo amargo y Jacaranda (se insertan entre Inicio y Fin)
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Naranjo amargo/ }));
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Jacaranda/ }));

    const stopsRegion = screen.getByRole('region', { name: 'Paradas del recorrido' });
    let items = within(stopsRegion).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent('InicioTorres de Serranos');
    expect(items[1]).toHaveTextContent('1Naranjo amargo');
    expect(items[2]).toHaveTextContent('2Jacaranda');
    expect(items[3]).toHaveTextContent('FinPalau de la Música');
    expect(items[0]!.querySelector('[data-stop-role="start"]')).not.toBeNull();
    expect(items[3]!.querySelector('[data-stop-role="end"]')).not.toBeNull();

    // Arrastrar Jacaranda (índice 2) antes de Naranjo amargo (índice 1) por Pointer Events
    const rects = [0, 40, 80, 120];
    items.forEach((el, idx) => {
      const top = rects[idx]!;
      el.getBoundingClientRect = () => ({ top, bottom: top + 40, height: 40, left: 0, right: 300, width: 300, x: 0, y: top, toJSON: () => ({}) });
    });
    const dragHandle = screen.getByRole('button', { name: 'Arrastrar Jacaranda' });
    fireEvent.pointerDown(dragHandle, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(dragHandle, { pointerId: 1, clientY: 50 });
    fireEvent.pointerUp(dragHandle, { pointerId: 1, clientY: 50 });

    items = within(stopsRegion).getAllByRole('listitem');
    expect(items[1]).toHaveTextContent('1Jacaranda');
    expect(items[2]).toHaveTextContent('2Naranjo amargo');

    // Reordenar también con botón accesible Subir Naranjo amargo
    await user.click(screen.getByRole('button', { name: 'Subir Naranjo amargo' }));
    items = within(stopsRegion).getAllByRole('listitem');
    expect(items[1]).toHaveTextContent('1Naranjo amargo');
    expect(items[2]).toHaveTextContent('2Jacaranda');

    // Eliminar Jacaranda y comprobar que el tema automático es 'mixta'
    await user.click(screen.getByRole('button', { name: 'Quitar parada Jacaranda' }));
    items = within(stopsRegion).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[1]).toHaveTextContent('1Naranjo amargo');
    expect(items[2]).toHaveTextContent('FinPalau de la Música');

    await user.click(screen.getByRole('button', { name: 'Guardar ruta' }));
    await waitFor(() => expect(mockCreateRoute).toHaveBeenCalledTimes(1));
    expect(mockCreateRoute).toHaveBeenCalledWith({
      name: 'Del río al Palau',
      theme: 'mixta',
      shape: 'lineal',
      description: 'Ruta personal con 3 puntos.',
      stops: [
        expect.objectContaining({ id: 13, name: 'Torres de Serranos' }),
        expect.objectContaining({ id: 101, name: 'Naranjo amargo' }),
        expect.objectContaining({ id: 223, name: 'Palau de la Música' }),
      ],
    });

    expect(await screen.findByRole('heading', { name: 'Del río al Palau' })).toBeInTheDocument();

    // Simular cierre y reapertura cargando /rutas/42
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

  it('el panel inferior muestra todas las candidatas sin buscador y pagina con Ver más', async () => {
    const user = userEvent.setup();
    mockPois.mockResolvedValue([]);
    mockTrees.mockResolvedValue({
      center: { latitude: 39.4699, longitude: -0.3763 },
      radius: 10000,
      returned: 105,
      total: 105,
      limit: 2000,
      language: 'es',
      cached: false,
      trees: Array.from({ length: 105 }, (_, i) => ({
        id: 500 + i,
        speciesId: 12,
        displayName: `Árbol ${i + 1}`,
        scientificName: null,
        commonName: `Árbol ${i + 1}`,
        latitude: 39.46 + i / 1000,
        longitude: -0.37,
        distance: 100 + i * 50,
      })),
    });

    renderCreate();
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    const sheet = screen.getByTestId('route-picker-sheet');
    expect(within(sheet).queryByRole('textbox')).toBeNull();
    expect(await within(sheet).findByRole('button', { name: /^Árbol 10planta/ })).toBeInTheDocument();
    expect(within(sheet).getAllByRole('listitem')).toHaveLength(101); // 100 candidatas + botón Ver más
    expect(within(sheet).queryByRole('button', { name: /^Árbol 105planta/ })).toBeNull();

    await user.click(within(sheet).getByRole('button', { name: 'Ver más' }));
    expect(await within(sheet).findByRole('button', { name: /^Árbol 105planta/ })).toBeInTheDocument();
    expect(within(sheet).getAllByRole('listitem')).toHaveLength(105);
  });

  it('agrupa las candidatas por tipo: botánica, POI y comercio patrocinado', async () => {
    const user = userEvent.setup();
    mockSponsors.mockResolvedValue([{
      id: 9, name: 'Café Central', businessName: 'Café Central', sponsorLocation: 'Mercado',
      latitude: 39.4695, longitude: -0.375,
    }]);

    renderCreate();
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    const sheet = screen.getByTestId('route-picker-sheet');
    const botanical = await within(sheet).findByRole('group', { name: 'Botánica' });
    const pois = within(sheet).getByRole('group', { name: 'POI cultural' });
    const sponsors = within(sheet).getByRole('group', { name: 'Comercio patrocinado' });

    expect(within(botanical).getByRole('button', { name: /Naranjo amargo/ })).toBeInTheDocument();
    expect(within(botanical).queryByRole('button', { name: /Torres de Serranos/ })).toBeNull();
    expect(within(pois).getByRole('button', { name: /Torres de Serranos/ })).toBeInTheDocument();
    expect(within(sponsors).getByRole('button', { name: /Café Central/ })).toBeInTheDocument();
  });

  it('mapea errores 409, 401, 502 y sin conexión sin perder el borrador', async () => {
    const user = userEvent.setup();
    renderCreate();

    await user.type(screen.getByLabelText('Nombre de la ruta'), 'Duplicada');
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Torres de Serranos/ }));
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Palau de la Música/ }));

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

  it('usa fondo claro, turquesa en inicio/paradas/CTA y lila selection en Fin sin verde dehesa', async () => {
    const user = userEvent.setup();
    const { container } = renderCreate();

    const pageRoot = container.firstElementChild as HTMLElement;
    expect(pageRoot).toHaveClass('bg-surface', 'text-ink');
    expect(pageRoot).not.toHaveClass('route-page-bg');

    await user.type(screen.getByLabelText('Nombre de la ruta'), 'Paleta clara mock');
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Torres de Serranos/ }));
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Naranjo amargo/ }));
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Palau de la Música/ }));

    const stopsRegion = screen.getByRole('region', { name: 'Paradas del recorrido' });
    const startBadge = stopsRegion.querySelector('[data-stop-role="start"]') as HTMLElement;
    const midBadge = stopsRegion.querySelector('[data-stop-role="intermediate"]') as HTMLElement;
    const endBadge = stopsRegion.querySelector('[data-stop-role="end"]') as HTMLElement;
    expect(startBadge).toHaveClass('bg-catalog-teal', 'text-on-accent');
    expect(midBadge).toHaveClass('bg-catalog-teal', 'text-on-accent');
    expect(endBadge).toHaveClass('bg-selection', 'text-on-accent');

    expect(screen.getByRole('button', { name: 'Quitar parada Torres de Serranos' })).toHaveClass('text-muted');

    const saveBtn = screen.getByRole('button', { name: 'Guardar ruta' });
    expect(saveBtn).toHaveClass('bg-catalog-teal', 'text-on-accent');

    mockCreateRoute.mockRejectedValueOnce(Object.assign(new Error('409'), { status: 409 }));
    await user.click(saveBtn);
    expect(await screen.findByRole('alert')).toHaveClass('text-danger-strong');

    expect(container.querySelector('.bg-accent, .text-accent, .bg-accent-soft')).toBeNull();
  });

  it('permite elegir Circular o Lineal, cierra la preview en Circular y envía shape al crear', async () => {
    const user = userEvent.setup();
    const circularRoute: RouteDetailData = {
      id: 77,
      name: 'Anillo de prueba',
      theme: 'cultural',
      shape: 'circular',
      lengthCategory: 'corta',
      distanceMeters: 1500,
      durationSeconds: 1200,
      start: { latitude: 39.4792, longitude: -0.3762 },
      description: 'Ruta personal con 2 puntos.',
      stopsCount: 2,
      userId: TEST_TEACHER.id,
      origin: 'Usuario',
      stops: [
        { kind: 'poi', id: 13, name: 'Torres de Serranos', latitude: 39.4792, longitude: -0.3762, speciesId: null },
        { kind: 'poi', id: 223, name: 'Palau de la Música', latitude: 39.4661, longitude: -0.3605, speciesId: null },
      ],
      path: [
        { latitude: 39.4792, longitude: -0.3762 },
        { latitude: 39.4661, longitude: -0.3605 },
        { latitude: 39.4792, longitude: -0.3762 },
      ],
    };
    mockCreateRoute.mockResolvedValueOnce(circularRoute);
    mockFetchRouteDetail.mockResolvedValueOnce(circularRoute);

    renderCreate();

    const linealRadio = screen.getByRole('radio', { name: 'Lineal' });
    const circularRadio = screen.getByRole('radio', { name: 'Circular' });
    expect(linealRadio).toHaveAttribute('aria-checked', 'true');
    expect(circularRadio).toHaveAttribute('aria-checked', 'false');

    await user.type(screen.getByLabelText('Nombre de la ruta'), 'Anillo de prueba');
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Torres de Serranos/ }));
    await user.click(screen.getByRole('button', { name: 'Añadir parada' }));
    await user.click(await within(screen.getByTestId('route-picker-sheet')).findByRole('button', { name: /Palau de la Música/ }));

    expect(screen.queryByText('Recorrido circular cerrado')).toBeNull();
    await waitFor(() => expect(leafletMock.polyline).toHaveBeenLastCalledWith(
      [[39.4792, -0.3762], [39.4661, -0.3605]],
      expect.anything(),
    ));

    await user.click(circularRadio);
    expect(circularRadio).toHaveAttribute('aria-checked', 'true');
    expect(linealRadio).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Recorrido circular cerrado')).toBeInTheDocument();
    await waitFor(() => expect(leafletMock.polyline).toHaveBeenLastCalledWith(
      [[39.4792, -0.3762], [39.4661, -0.3605], [39.4792, -0.3762]],
      expect.anything(),
    ));

    await user.click(screen.getByRole('button', { name: 'Guardar ruta' }));
    await waitFor(() => expect(mockCreateRoute).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Anillo de prueba',
      shape: 'circular',
    })));
    expect(await screen.findByRole('heading', { name: 'Anillo de prueba' })).toBeInTheDocument();
  });
});
