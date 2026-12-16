import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

vi.setConfig({ testTimeout: 15000 });
import '@testing-library/jest-dom/vitest';
import { AppContext } from '../../context/state';
import type { AppState } from '../../context/state';
import { DEFAULT_USER_PREFERENCES } from '../../services/userPreferences';
import { dictionaries } from '../../i18n/strings';
import type { Mode } from '../../types';
import { MapPage } from './MapPage';
import { clearPaintedRoute, getPaintedRoute } from './paintedRoute';
import {
  finishRouteProgress,
  loadActiveRouteProgress,
  loadApproachingRouteId,
  loadRouteProgress,
  saveRouteProgress,
  startRouteProgress,
  stopProgressId,
} from '../../services/routeProgress';

/** MapPage usa useSearchParams («Ver en el mapa»): todo render lleva router. */
function renderMap(ui: React.ReactNode = <MapPage />, route = '/mapa') {
  return render(<MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>);
}

/** Estado de contexto mínimo con el modo fijado para probar reacciones al modo. */
function appStateWith(mode: Mode | null): AppState {
  return {
    mode,
    setMode: () => {},
    lang: 'es',
    setLang: () => {},
    preferences: DEFAULT_USER_PREFERENCES,
    updatePreferences: () => {},
    resetPreferences: () => {},
    t: (key, vars) => {
      let text = dictionaries.es[key] ?? key;
      if (vars) {
        for (const [name, value] of Object.entries(vars)) {
          text = text.replaceAll(`{${name}}`, String(value));
        }
      }
      return text;
    },
  };
}

const leaflet = vi.hoisted(() => {
  const map = {
    on: vi.fn(),
    off: vi.fn(),
    remove: vi.fn(),
    setView: vi.fn(),
    invalidateSize: vi.fn(),
    flyTo: vi.fn(),
    fitBounds: vi.fn(),
    getZoom: vi.fn(() => 15),
    getCenter: vi.fn(() => ({ lat: 39.45, lng: -0.36 })),
    getBounds: vi.fn(() => ({
      getWest: () => -0.5,
      getNorth: () => 39.6,
      getEast: () => -0.2,
      getSouth: () => 39.3,
      contains: () => true,
    })),
    getBoundsZoom: vi.fn(() => 15),
  };
  const marker = {
    addTo: vi.fn(function (this: unknown) { return this; }),
    on: vi.fn(),
    setLatLng: vi.fn(),
    bindTooltip: vi.fn(function (this: unknown) { return this; }),
    unbindTooltip: vi.fn(function (this: unknown) { return this; }),
    bindPopup: vi.fn(function (this: unknown) { return this; }),
    openPopup: vi.fn(function (this: unknown) { return this; }),
    getElement: vi.fn(() => null),
    getLatLng: vi.fn(() => ({ lat: 39.47, lng: -0.37 })),
    remove: vi.fn(),
    options: {} as Record<string, unknown>,
  };
  const layerGroup = {
    addLayer: vi.fn(function (this: unknown) { return this; }),
    addTo: vi.fn(function (this: unknown) { return this; }),
    remove: vi.fn(),
  };
  const circle = {
    addTo: vi.fn(function (this: unknown) { return this; }),
    setLatLng: vi.fn(function (this: unknown) { return this; }),
    setRadius: vi.fn(function (this: unknown) { return this; }),
    remove: vi.fn(),
    getBounds: vi.fn(() => ({ pad: () => ({}) })),
  };
  const line = {
    addTo: vi.fn(function (this: unknown) { return this; }),
    getBounds: vi.fn(() => ({ pad: () => ({}) })),
  };
  return {
    map,
    marker,
    layerGroup,
    layerGroupFactory: vi.fn(() => layerGroup),
    circle,
    mapFactory: vi.fn(() => map),
    tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
    markerFactory: vi.fn(() => marker),
    circleFactory: vi.fn(() => circle),
    polylineFactory: vi.fn(() => line),
    divIcon: vi.fn(() => ({})),
    latLngBounds: vi.fn(() => ({ pad: () => ({}) })),
    latLng: vi.fn((point: [number, number]) => ({ lat: point[0], lng: point[1] })),
    point: vi.fn(() => ({})),
  };
});

vi.mock('leaflet', () => ({
  default: {
    map: leaflet.mapFactory,
    tileLayer: leaflet.tileLayer,
    marker: leaflet.markerFactory,
    circle: leaflet.circleFactory,
    circleMarker: vi.fn(() => ({ addTo: vi.fn(() => ({})), on: vi.fn(), bindTooltip: vi.fn() })),
    layerGroup: leaflet.layerGroupFactory,
    polyline: leaflet.polylineFactory,
    divIcon: leaflet.divIcon,
    latLngBounds: leaflet.latLngBounds,
    latLng: leaflet.latLng,
    point: leaflet.point,
    canvas: vi.fn(() => ({})),
  },
}));

// La capa de zonas verdes (NM-08) tiene su propia suite; aquí solo se comprueba
// cuándo la enciende, apaga y resalta el mapa.
const greenAreas = vi.hoisted(() => {
  const layer = { select: vi.fn(), fit: vi.fn(() => true), remove: vi.fn() };
  return {
    layer,
    add: vi.fn((..._args: unknown[]) => layer),
    fetch: vi.fn(async () => [{
      id: 1,
      groupSlug: 'jardin-de-las-hesperides',
      groupName: 'Jardín de las Hespérides',
      center: { latitude: 39.4775, longitude: -0.3882 },
      bbox: [-0.389, 39.477, -0.387, 39.478],
      featured: true,
      plants: 69,
    }]),
  };
});
vi.mock('./greenAreasLayer', () => ({ addGreenAreasLayer: greenAreas.add }));
// La descarga de zonas (NM-08) tiene su propia suite; aquí solo se comprueba
// cuándo se ofrece sobre el mapa y con qué datos.
vi.mock('../../components/OfflineZone', () => ({
  OfflineZoneCard: (props: { groupSlug: string; bbox: number[]; plantCount?: number; onSaved?: (record: { name: string }) => void; onClose?: () => void }) => (
    <div>
      <button type="button" data-bbox={props.bbox.join(',')} data-plants={props.plantCount} onClick={() => props.onSaved?.({ name: 'Jardín de las Hespérides' })}>Descargar zona {props.groupSlug}</button>
      <button type="button" onClick={props.onClose}>Cerrar descarga</button>
    </div>
  ),
  OfflineSavedToast: (props: { name: string; onClose: () => void }) => (
    <div role="status">Descargado {props.name}<button type="button" onClick={props.onClose}>Cerrar aviso</button></div>
  ),
}));
// Solo la capa de zonas se simula; las plantas de un parque salen del fetch del test.
vi.mock('../../services/greenAreas', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/greenAreas')>()),
  fetchGreenAreas: greenAreas.fetch,
}));

const geo = {
  watchPosition: vi.fn(),
  clearWatch: vi.fn(),
  getCurrentPosition: vi.fn(),
};

/** El cargador espera a la posición: los tests que cargan plantas la fijan. */
function withPosition(latitude = 39.48, longitude = -0.38) {
  geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
    success({ coords: { latitude, longitude, accuracy: 25 } });
  });
}
/** Caso sin GPS: se carga el inventario completo. */
function withoutGps() {
  Object.defineProperty(navigator, 'permissions', {
    configurable: true,
    value: { query: vi.fn(async () => ({ state: 'denied' })) },
  });
}

describe('MapPage', () => {
  beforeEach(() => {
    clearPaintedRoute();
    window.localStorage.clear();
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: geo });
    geo.watchPosition.mockReset().mockReturnValue(7);
    geo.getCurrentPosition.mockReset();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/trees')
        ? { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
        : { ok: true, json: async () => [] }
    ) as Response));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('522-1: mantiene el mapa base si el permiso de ubicación es denegado', () => {
    geo.watchPosition.mockImplementation((_success, error) => {
      error({ code: 1, message: 'Permission denied' });
      return 7;
    });

    renderMap();

    expect(leaflet.mapFactory).toHaveBeenCalledWith(expect.any(HTMLDivElement), expect.objectContaining({
      center: [39.4699, -0.3763],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    }));
    expect(leaflet.tileLayer).toHaveBeenCalledWith(expect.stringContaining('tile.openstreetmap.org'), expect.any(Object));
    expect(leaflet.markerFactory).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Mapa' })).toBeInTheDocument();
  });

  it('519-1: muestra el mapa y libera el recurso al desmontarse', () => {
    const { unmount } = renderMap();

    expect(screen.getByRole('textbox', { name: 'Buscar sitios en el mapa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Centrar el mapa en mi ubicación' })).toBeInTheDocument();
    expect(geo.watchPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), expect.objectContaining({ enableHighAccuracy: true }));

    unmount();

    expect(leaflet.map.remove).toHaveBeenCalledOnce();
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
  });

  it('520-3: añade el marcador y el radio de precisión y centra el mapa en la ubicación recibida', () => {
    renderMap();
    const onPosition = geo.watchPosition.mock.calls[0][0];
    onPosition({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });

    expect(leaflet.markerFactory).toHaveBeenCalledWith([39.48, -0.38], expect.objectContaining({
      keyboard: false,
      interactive: false,
      zIndexOffset: 1000,
    }));
    expect(leaflet.circleFactory).toHaveBeenCalledWith([39.48, -0.38], expect.objectContaining({ radius: 1000 }));
    expect(leaflet.map.setView).toHaveBeenCalledWith([39.48, -0.38], 16, { animate: true });
  });

  it('se centra al entrar al mapa, pero no con cada posición posterior del GPS', () => {
    renderMap();
    const onPosition = geo.watchPosition.mock.calls[0][0];
    onPosition({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    expect(leaflet.map.setView).toHaveBeenCalledTimes(1);

    leaflet.map.setView.mockClear();
    onPosition({ coords: { latitude: 39.49, longitude: -0.39, accuracy: 25 } });
    expect(leaflet.map.setView).not.toHaveBeenCalled();
  });

  it('el botón de centrar vuelve a centrar en el usuario', () => {
    renderMap();
    const onPosition = geo.watchPosition.mock.calls[0][0];
    onPosition({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    leaflet.map.flyTo.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Centrar el mapa en mi ubicación' }));
    expect(leaflet.map.flyTo).toHaveBeenCalledWith([39.48, -0.38], 16);
  });

  it('permite buscar un lugar y anuncia cuando no hay resultados', async () => {
    renderMap();
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar sitios en el mapa' }), { target: { value: 'Xàtiva' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(await screen.findByText(/No se encontraron lugares con ese nombre/)).toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('nominatim'))).toHaveLength(1));
  });

  it('908: pinta cada planta del inventario con su icono, sin etiqueta de nombre', async () => {
    withoutGps();
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/trees')
        ? {
            nextOffset: null,
            trees: [
              { id: 1, speciesId: 5, displayName: 'Naranjo amargo', latitude: 39.47, longitude: -0.37 },
              { id: 2, speciesId: null, displayName: 'Planta sin identificar', latitude: 39.48, longitude: -0.38 },
            ],
          }
        : [],
    })) as unknown as typeof fetch);

    renderMap();

    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith([39.47, -0.37], expect.objectContaining({ title: 'Naranjo amargo', alt: 'Naranjo amargo' })));
    expect(leaflet.markerFactory).toHaveBeenCalledWith([39.48, -0.38], expect.objectContaining({ title: 'Planta sin identificar' }));
    const iconCalls = leaflet.divIcon.mock.calls as unknown as Array<[{ className: string; html?: HTMLElement }]>;
    const icons = iconCalls.map(([options]) => options).filter((o) => o.className === 'plant-icon');
    expect(icons).toHaveLength(2);
    expect(icons[0].html?.className).toBe('plant-pin');
    expect(icons[0].html?.querySelector('.plant-pin__label')).toBeNull();
    expect(icons[1].html?.className).toBe('plant-pin plant-pin--unidentified');
  });

  it('908: avisa si no se pueden cargar las plantas y mantiene el mapa', async () => {
    withPosition();
    vi.mocked(fetch).mockRejectedValue(new Error('network'));
    renderMap();

    expect(await screen.findByText('No se pudieron cargar las plantas del mapa.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Mapa' })).toBeInTheDocument();
  });

  it('pide permiso antes de usar la ubicación y arranca el seguimiento al concederlo', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'prompt' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });

    renderMap();

    expect(await screen.findByRole('button', { name: 'Permitir ubicación' })).toBeInTheDocument();
    expect(geo.watchPosition).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Permitir ubicación' }));

    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('con el permiso denegado muestra el botón para reactivar la ubicación y no sigue al usuario', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'denied' })) },
    });

    renderMap();

    expect(await screen.findByRole('button', { name: 'Volver a pedir la ubicación' })).toBeInTheDocument();
    expect(geo.watchPosition).not.toHaveBeenCalled();
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('la pestaña «En la zona» llena solo su lista, sin cambiar el mapa', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    vi.mocked(fetch).mockImplementation((async (url: string) => {
      const requestUrl = new URL(String(url));
      if (requestUrl.pathname.includes('/trees/nearby')) {
        const inZone = requestUrl.searchParams.get('lat') === '39.45';
        return { ok: true, json: async () => ({
          center: { latitude: 39.48, longitude: -0.38 }, radius: 1000,
          returned: 1, total: 1, limit: 20000, language: 'es',
          trees: inZone
            ? [{ id: 20, speciesId: 9, displayName: 'Olivo', latitude: 39.45, longitude: -0.36, distance: 10 }]
            : [{ id: 9, speciesId: 3, displayName: 'Almez', latitude: 39.48, longitude: -0.38, distance: 50 }],
        }) };
      }
      return { ok: true, json: async () => [] };
    }) as unknown as typeof fetch);

    renderMap();
    fireEvent.click(screen.getByRole('button', { name: /explorar/i }));
    expect(await screen.findByText('Almez')).toBeInTheDocument();
    expect(screen.queryByText('Olivo')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Cercanos' })).toHaveAttribute('aria-selected', 'true');

    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith(
      [39.48, -0.38], expect.objectContaining({ title: 'Almez' })));
    const plantMarkers = () => (leaflet.markerFactory.mock.calls as unknown as Array<[unknown, { title?: string }]>)
      .filter((call) => call[1]?.title !== undefined).length;
    const markersBefore = plantMarkers();
    fireEvent.click(screen.getByRole('tab', { name: 'En la zona' }));
    expect(await screen.findByText('Plantas y puntos de interés en la zona')).toBeInTheDocument();
    expect(await screen.findByText('Olivo')).toBeInTheDocument();
    // El mapa no se vuelve a pintar y la otra pestaña sigue intacta.
    expect(plantMarkers()).toBe(markersBefore);
    fireEvent.click(screen.getByRole('tab', { name: 'Cercanos' }));
    expect(await screen.findByText('Almez')).toBeInTheDocument();
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('muestra las plantas cercanas del backend como marcadores con distancia en el popup', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    // La posición la fija el hook de permisos vía getCurrentPosition.
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    // Cada endpoint recibe su forma: cercanas con datos, paginación de globales vacía.
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/trees/nearby')
        ? {
            center: { latitude: 39.48, longitude: -0.38 },
            radius: 1000,
            returned: 1,
            total: 1,
            limit: 20000,
            language: 'es',
            trees: [{
              id: 7, speciesId: 3, scientificName: 'Celtis australis', commonName: 'Almez',
              displayName: 'Almez', latitude: 39.4795, longitude: -0.3795, distance: 250,
            }],
          }
        : String(url).includes('/trees')
          ? { nextOffset: null, trees: [] }
          : [],
    })) as unknown as typeof fetch);

    renderMap();
    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    const onPosition = geo.watchPosition.mock.calls[0][0];
    await act(async () => {
      onPosition({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });

    // El panel «Explorar cerca» solo se monta al abrirlo.
    fireEvent.click(screen.getByRole('button', { name: /explorar/i }));
    expect(await screen.findByText('Almez')).toBeInTheDocument();
    expect(screen.getByText('250 m')).toBeInTheDocument();
    expect(leaflet.layerGroupFactory).toHaveBeenCalled();
    expect(leaflet.layerGroup.addTo).toHaveBeenCalledWith(leaflet.map);
    // El marcador de planta es interactivo (tiene popup), a diferencia del de usuario.
    expect(leaflet.markerFactory).toHaveBeenCalledWith([39.4795, -0.3795], expect.objectContaining({
      title: 'Almez',
    }));
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('agrupa las plantas cercanas del mismo tipo y abre su ficha sin mover el mapa', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    // La posición la fija el hook de permisos vía getCurrentPosition.
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    // Cada endpoint recibe su forma: cercanas con dos Plátanos de sombra
    // vecinos (misma fila), paginación de globales vacía.
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/trees/nearby')
        ? {
            center: { latitude: 39.48, longitude: -0.38 },
            radius: 1000,
            returned: 2,
            total: 2,
            limit: 20000,
            language: 'es',
            trees: [
              {
                id: 7, speciesId: 3, scientificName: 'Platanus hispanica', commonName: 'Plátano de sombra',
                displayName: 'Plátano de sombra', latitude: 39.4795, longitude: -0.3795, distance: 250,
              },
              {
                id: 8, speciesId: 3, scientificName: 'Platanus hispanica', commonName: 'Plátano de sombra',
                displayName: 'Plátano de sombra', latitude: 39.4798, longitude: -0.3795, distance: 280,
              },
            ],
          }
        : String(url).includes('/trees')
          ? { nextOffset: null, trees: [] }
          : [],
    })) as unknown as typeof fetch);

    const onOpenPlant = vi.fn();
    renderMap(<MapPage onOpenPlant={onOpenPlant} />);
    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    const onPosition = geo.watchPosition.mock.calls[0][0];
    await act(async () => {
      onPosition({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });

    // Un solo marcador de planta con la pastilla de recuento (2 ejemplares).
    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalled());
    const iconCalls = leaflet.divIcon.mock.calls as unknown as Array<[{ className: string; html?: HTMLElement }]>;
    const plantIcons = iconCalls.map(([options]) => options).filter((o) => o.className === 'plant-icon');
    expect(plantIcons).toHaveLength(1);
    expect(plantIcons[0].html?.querySelector('.plant-pin__count')?.textContent).toBe('2');

    // Al tocar el grupo se pinta su área y se abre la ficha de su especie; el
    // mapa no se mueve (PA 691: al volver conserva centro y zoom).
    leaflet.map.setView.mockClear();
    leaflet.map.flyTo.mockClear();
    const onClick = leaflet.marker.on.mock.calls.find(([event]) => event === 'click')?.[1] as () => void;
    act(() => { onClick(); });
    const areaCall = (leaflet.circleFactory.mock.calls as unknown as Array<[unknown, { className?: string }]>)
      .find(([, options]) => options.className === 'plant-group-area');
    expect(areaCall).toBeDefined();
    expect(leaflet.map.fitBounds).not.toHaveBeenCalled();
    expect(leaflet.map.setView).not.toHaveBeenCalled();
    expect(leaflet.map.flyTo).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: /ver ficha/i }));
    expect(onOpenPlant).toHaveBeenCalledWith(expect.objectContaining({
      speciesId: 3,
      count: 2,
      displayName: 'Plátano de sombra',
    }));
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('PA 690: tocar una planta abre su ficha con los datos de ese punto', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/trees/nearby')
        ? {
            center: { latitude: 39.48, longitude: -0.38 },
            radius: 1000,
            returned: 1,
            total: 1,
            limit: 20000,
            language: 'es',
            trees: [{
              id: 7, speciesId: 3, scientificName: 'Celtis australis', commonName: 'Almez',
              displayName: 'Almez', latitude: 39.4795, longitude: -0.3795, distance: 250,
            }],
          }
        : { nextOffset: null, trees: [] },
    })) as unknown as typeof fetch);

    const onOpenPlant = vi.fn();
    renderMap(<MapPage onOpenPlant={onOpenPlant} />);
    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    const onPosition = geo.watchPosition.mock.calls[0][0];
    await act(async () => {
      onPosition({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });

    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith([39.4795, -0.3795], expect.objectContaining({ title: 'Almez' })));
    leaflet.map.setView.mockClear();
    leaflet.map.flyTo.mockClear();
    const onClick = leaflet.marker.on.mock.calls.find(([event]) => event === 'click')?.[1] as () => void;
    act(() => { onClick(); });
    fireEvent.click(await screen.findByRole('button', { name: /ver ficha/i }));

    expect(onOpenPlant).toHaveBeenCalledWith(expect.objectContaining({
      id: 7,
      speciesId: 3,
      displayName: 'Almez',
      latitude: 39.4795,
      longitude: -0.3795,
    }));
    // Abrir la ficha no cambia la vista: al volver se conservan centro y zoom.
    expect(leaflet.map.setView).not.toHaveBeenCalled();
    expect(leaflet.map.flyTo).not.toHaveBeenCalled();
    expect(leaflet.map.fitBounds).not.toHaveBeenCalled();
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('el área azul de búsqueda sigue al radio del modo (deslizador y aventura fija)', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    localStorage.setItem('naturemaps:radius', '5000');

    const esencial = appStateWith('esencial');
    const aventura = appStateWith('aventura');
    const view = renderMap(
      <AppContext.Provider value={esencial}>
        <MapPage />
      </AppContext.Provider>,
    );

    // El círculo se crea al conocer la posición, con el radio del deslizador.
    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    const onPosition = geo.watchPosition.mock.calls[0][0];
    await act(async () => {
      onPosition({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    expect(leaflet.circleFactory).toHaveBeenCalledWith([39.48, -0.38], expect.objectContaining({ radius: 5000 }));

    // Al pasar a aventura el área pasa al radio fijo y vuelve al salir del modo.
    view.rerender(
      <MemoryRouter initialEntries={['/mapa']}>
        <AppContext.Provider value={aventura}>
          <MapPage />
        </AppContext.Provider>
      </MemoryRouter>,
    );
    expect(leaflet.circleFactory).toHaveBeenCalledWith([39.48, -0.38], expect.objectContaining({ radius: 5000 }));
    view.rerender(
      <MemoryRouter initialEntries={['/mapa']}>
        <AppContext.Provider value={esencial}>
          <MapPage />
        </AppContext.Provider>
      </MemoryRouter>,
    );
    expect(leaflet.circleFactory).toHaveBeenCalled();

    localStorage.removeItem('naturemaps:radius');
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('una nueva posición a mitad de carga no corta la descarga en curso', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    let pages = 0;
    vi.mocked(fetch).mockImplementation((async (url: string) => {
      const requestUrl = new URL(String(url));
      if (requestUrl.pathname.includes('/trees/nearby')) {
        pages++;
        if (pages === 2) await gate; // segunda página a medias
        return { ok: true, json: async () => ({
          center: { latitude: 39.48, longitude: -0.38 }, radius: 1000, returned: 1,
          total: 3, limit: 20000, language: 'es',
          trees: [{ id: pages, speciesId: 3, displayName: `Planta ${pages}`, latitude: 39.4795, longitude: -0.3795, distance: 10 }],
        }) };
      }
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    renderMap();
    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    const onPosition = geo.watchPosition.mock.calls[0]?.[0] as ((p: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } }));
    await waitFor(() => expect(pages).toBeGreaterThanOrEqual(2));
    // Nueva posición lejana con la 2ª página pendiente: no debe abortar.
    const beforeMove = vi.mocked(fetch).mock.calls.filter((c) => String(c[0]).includes('limit=20000')).length;
    act(() => onPosition?.({ coords: { latitude: 39.6, longitude: -0.5, accuracy: 25 } }));
    expect(vi.mocked(fetch).mock.calls.filter((c) => String(c[0]).includes('limit=20000')).length).toBe(beforeMove);
    release?.();
    // La descarga continúa hasta el final (3 páginas) y publica plantas.
    await waitFor(() => expect(vi.mocked(fetch).mock.calls
      .filter((c) => String(c[0]).includes('limit=20000')).length).toBeGreaterThanOrEqual(3), { timeout: 5000 });
    await waitFor(() => expect(screen.queryByRole('button', { name: /Cargando plantas/ })).not.toBeInTheDocument(), { timeout: 5000 });
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('una segunda posición del GPS no aborta la carga en curso', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    vi.mocked(fetch).mockImplementation((async (url: string) => {
      const requestUrl = new URL(String(url));
      if (requestUrl.pathname.includes('/trees/nearby')) {
        if (requestUrl.searchParams.get('limit') === '20000') await gate;
        return { ok: true, json: async () => ({
          center: { latitude: 39.48, longitude: -0.38 }, radius: 1000, returned: 1,
          total: 1, limit: 20000, language: 'es',
          trees: [{ id: 1, speciesId: 3, displayName: 'Almez', latitude: 39.4795, longitude: -0.3795, distance: 10 }],
        }) };
      }
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    renderMap();
    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    const onPosition = geo.watchPosition.mock.calls[0]?.[0] as ((p: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } }));
    await waitFor(() => expect(vi.mocked(fetch).mock.calls
      .filter((call) => String(call[0]).includes('limit=20000'))).toHaveLength(1));
    // Segunda posición casi idéntica mientras la petición sigue pendiente.
    act(() => onPosition?.({ coords: { latitude: 39.48001, longitude: -0.38001, accuracy: 25 } }));
    expect(vi.mocked(fetch).mock.calls.filter((call) => String(call[0]).includes('limit=20000'))).toHaveLength(1);
    release?.();
    await waitFor(() => expect(screen.queryByRole('button', { name: /Cargando plantas/ })).not.toBeInTheDocument(), { timeout: 5000 });
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('las plantas se pintan página a página, sin esperar a la última', async () => {
    withPosition(39.47, -0.37);
    let releaseSecond: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { releaseSecond = resolve; });
    vi.mocked(fetch).mockImplementation((async (url: string) => {
      const requestUrl = new URL(String(url));
      if (requestUrl.pathname.includes('/trees/nearby')) {
        const offset = Number(requestUrl.searchParams.get('offset') ?? 0);
        if (offset === 1) await gate;
        return { ok: true, json: async () => ({
          center: { latitude: 39.4699, longitude: -0.3763 }, radius: 10000,
          returned: 1, total: 2, limit: 20000, language: 'es',
          trees: [{ id: offset + 1, speciesId: 3, displayName: `Planta ${offset + 1}`, latitude: 39.47 + offset * 0.001, longitude: -0.37, distance: 100 }],
        }) };
      }
      return { ok: true, json: async () => [] };
    }) as unknown as typeof fetch);

    renderMap();
    // La primera página ya pinta su planta mientras la segunda está retenida.
    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith(
      [39.47, -0.37], expect.objectContaining({ title: 'Planta 1' })), { timeout: 5000 });
    releaseSecond?.();
    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith(
      [39.471, -0.37], expect.objectContaining({ title: 'Planta 2' })), { timeout: 5000 });
  });

  it('el círculo de carga va por el perímetro, está bajo el buscador y se retira al terminar', async () => {
    let releaseSecond: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { releaseSecond = resolve; });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    vi.mocked(fetch).mockImplementation((async (url: string) => {
      const requestUrl = new URL(String(url));
      if (requestUrl.pathname.includes('/trees/nearby')) {
        const offset = Number(requestUrl.searchParams.get('offset') ?? 0);
        if (offset === 1) await gate;
        return {
          ok: true,
          json: async () => ({
            center: { latitude: 39.48, longitude: -0.38 }, radius: 1000,
            returned: offset < 2 ? 1 : 0, total: 2, limit: 20000, language: 'es',
            trees: offset < 2 ? [{
              id: offset + 1, speciesId: 3, displayName: 'Almez', latitude: 39.4795,
              longitude: -0.3795, distance: offset * 10,
            }] : [],
          }),
        };
      }
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    const { unmount } = renderMap();
    const circle = await screen.findByRole('button', { name: /Cargando plantas/ });
    // Bajo la barra de búsqueda (top-20), no encima (top-4).
    expect(circle.parentElement).toHaveClass('top-20');
    // El perímetro se dibuja con strokeDashoffset sobre un circle.
    const ring = circle.querySelector('circle[stroke="var(--color-accent)"]');
    expect(ring?.getAttribute('stroke-dashoffset')).not.toBe(ring?.getAttribute('stroke-dasharray'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); // no bloquea

    // La tarjeta se retira a los 3 s mientras la segunda página sigue pendiente.
    await waitFor(() => expect(screen.queryByText(/Cargando plantas/)).not.toBeInTheDocument(), { timeout: 5000 });
    expect(circle).toBeInTheDocument();
    // Solo un clic del usuario la reabre (la espera de la 2ª página no la toca).
    fireEvent.click(circle);
    expect(screen.getByText(/Cargando plantas/)).toHaveClass('plant-progress-card--entering');

    // Al terminar la carga desaparecen círculo y tarjeta.
    releaseSecond?.();
    await waitFor(() => expect(vi.mocked(fetch).mock.calls
      .map((call) => new URL(String(call[0])))
      .filter((url) => url.searchParams.get('limit') === '20000')).toHaveLength(2));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Cargando plantas/ })).not.toBeInTheDocument(), { timeout: 5000 });
    unmount();
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('oculta las plantas de las zonas cuando la capa está activa', async () => {
    withPosition(39.47, -0.38);
    vi.mocked(fetch).mockImplementation((async (url: string) => {
      const requestUrl = new URL(String(url));
      if (requestUrl.pathname.includes('/trees/nearby')) {
        return { ok: true, json: async () => ({
          center: { latitude: 39.4699, longitude: -0.3763 }, radius: 10000, returned: 2, total: 2, limit: 20000, language: 'es',
          trees: [
            { id: 1, speciesId: 5, displayName: 'Dentro de zona', latitude: 39.46, longitude: -0.37, greenAreaId: 1, distance: 100 },
            { id: 2, speciesId: 5, displayName: 'Calle', latitude: 39.47, longitude: -0.38, distance: 200 },
          ],
        }) };
      }
      if (requestUrl.pathname.includes('/green-areas')) {
        return { ok: true, json: async () => ({ groups: [], areas: [] }) };
      }
      return { ok: true, json: async () => [] };
    }) as unknown as typeof fetch);

    renderMap();
    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith(
      [39.47, -0.38], expect.objectContaining({ title: 'Calle' })));
    expect(leaflet.markerFactory).not.toHaveBeenCalledWith(
      [39.46, -0.37], expect.anything());
  });

  it('«Ver en el mapa»: pinta los ejemplares de la especie y encuadra el mapa', async () => {
    // El effects actual pide la ficha y las ubicaciones al backend (no usa las
    // plantas cercanas), así que se simulan esas dos respuestas.
    const speciesDetail = {
      id: 3, scientificName: 'Platanus hispanica',
      names: [{ name: 'Plátano de sombra', language: 'es' }],
      profile: null, enrichment: null, image: null,
      locations: {
        total: 2, returned: 2, nextAfterId: null,
        items: [
          { id: 7, latitude: 39.4795, longitude: -0.3795, district: 'Ciutat Vella', neighborhood: null, source: 'VALENCIA_ARBOLADO', sourceUrl: null },
          { id: 8, latitude: 39.4797, longitude: -0.3795, district: 'Ciutat Vella', neighborhood: null, source: 'VALENCIA_ARBOLADO', sourceUrl: null },
        ],
      },
    };
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/species/3')
        ? speciesDetail
        : { nextOffset: null, trees: [] },
    })) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verEspecie=3');

    // Se pintan los ejemplares y el mapa encuadra su extensión.
    await waitFor(() => expect(leaflet.map.fitBounds).toHaveBeenCalled());
    expect(leaflet.latLngBounds).toHaveBeenCalledWith([[39.4795, -0.3795], [39.4797, -0.3795]]);
    expect(await screen.findByText(/Plátano de sombra/)).toBeInTheDocument();
  });

  it('«Ver en el mapa» con ?lat&lon centra el mapa en esa planta en lugar de encuadrar toda la especie', async () => {
    const speciesDetail = {
      id: 3, scientificName: 'Platanus hispanica',
      names: [{ name: 'Plátano de sombra', language: 'es' }],
      profile: null, enrichment: null, image: null,
      locations: {
        total: 2, returned: 2, nextAfterId: null,
        items: [
          { id: 7, latitude: 39.4795, longitude: -0.3795, district: 'Ciutat Vella', neighborhood: null, source: 'VALENCIA_ARBOLADO', sourceUrl: null },
          { id: 8, latitude: 39.4797, longitude: -0.3795, district: 'Ciutat Vella', neighborhood: null, source: 'VALENCIA_ARBOLADO', sourceUrl: null },
        ],
      },
    };
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/species/3') ? speciesDetail : { nextOffset: null, trees: [] },
    })) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verEspecie=3&lat=39.4797&lon=-0.3795');

    await waitFor(() => expect(leaflet.map.setView).toHaveBeenCalledWith([39.4797, -0.3795], 17));
    expect(leaflet.map.fitBounds).not.toHaveBeenCalled();
  });

  it('«Ver en el mapa»: avisa si la especie no tiene ejemplares en el área', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/trees/nearby')
        ? {
            center: { latitude: 39.48, longitude: -0.38 },
            radius: 1000,
            returned: 1,
            total: 1,
            limit: 20000,
            language: 'es',
            trees: [{
              id: 9, speciesId: 4, scientificName: 'Morus nigra', commonName: 'Morera',
              displayName: 'Morera', latitude: 39.4801, longitude: -0.3801, distance: 50,
            }],
          }
        : { nextOffset: null, trees: [] },
    })) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verEspecie=3');

    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    const onPosition = geo.watchPosition.mock.calls[0][0];
    await act(async () => {
      onPosition({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
      for (let i = 0; i < 10; i++) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    });

    // No se pinta área para una especie sin ejemplares en el área.
    expect(leaflet.circleFactory).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ className: 'plant-group-area' }),
    );
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('«Ver EN el mapa» de una ficha no centra en el usuario, encuadra el ejemplar', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    const detail = {
      id: 3, scientificName: 'Platanus hispanica',
      names: [{ name: 'Plátano de sombra', language: 'es' }],
      profile: null, enrichment: null, image: null,
      locations: {
        total: 1, returned: 1, nextAfterId: null,
        items: [
          { id: 7, latitude: 39.4795, longitude: -0.3795, district: 'Ciutat Vella', neighborhood: null, source: 'VALENCIA_ARBOLADO', sourceUrl: null },
        ],
      },
    };
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/species/3')
        ? detail
        : { nextOffset: null, trees: [] },
    })) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verEspecie=3');
    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    const onPosition = geo.watchPosition.mock.calls[0][0] as ((p: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } }));
    expect(leaflet.map.setView).not.toHaveBeenCalled();
    await waitFor(() => expect(leaflet.map.fitBounds).toHaveBeenCalled());
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('el navbar centra en el usuario aunque no se remonte el mapa', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });

    render(
      <MemoryRouter initialEntries={[{ pathname: '/mapa', state: { centerOnUser: 1 } }]}>
        <MapPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    const onPosition = geo.watchPosition.mock.calls[0][0] as ((p: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } }));
    expect(leaflet.map.setView).toHaveBeenCalledWith([39.48, -0.38], 16, { animate: true });
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('al entrar con una ruta, el primer dato del GPS no centra en el usuario', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/7')
        ? { ok: true, json: async () => ({
            id: 7, name: 'Ruta', theme: 'mixta', shape: 'circular', lengthCategory: 'corta',
            distanceMeters: 100, durationSeconds: 100, start: { latitude: 39.47, longitude: -0.37 },
            description: '', stopsCount: 0, stops: [],
            path: [{ latitude: 39.47, longitude: -0.37 }, { latitude: 39.471, longitude: -0.371 }],
          }) }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verRuta=7');
    const onPosition = geo.watchPosition.mock.calls[0][0] as ((p: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } }));
    expect(leaflet.map.setView).not.toHaveBeenCalled();
  });

  it('«Ver en el mapa» desde una ruta: pinta el recorrido y «Limpiar mapa» lo quita', async () => {
    const route = {
      id: 7,
      name: 'Historia bajo los árboles',
      theme: 'mixta',
      shape: 'circular',
      lengthCategory: 'corta',
      distanceMeters: 2280,
      durationSeconds: 1980,
      start: { latitude: 39.4699, longitude: -0.3763 },
      description: 'Plantas y patrimonio alternados.',
      stopsCount: 2,
      stops: [
        { kind: 'planta', id: 11, name: 'Naranjo', latitude: 39.4705, longitude: -0.3755, speciesId: 3 },
        { kind: 'poi', id: 22, name: 'Torre', latitude: 39.4706, longitude: -0.3754, speciesId: null },
      ],
      path: [
        { latitude: 39.4699, longitude: -0.3763 },
        { latitude: 39.4705, longitude: -0.3755 },
        { latitude: 39.4699, longitude: -0.3763 },
      ],
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/7')
        ? { ok: true, json: async () => route }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verRuta=7');

    // El recorrido se pinta como polilínea y el mapa se encuadra en él.
    await waitFor(() => expect(leaflet.polylineFactory).toHaveBeenCalled());
    expect(leaflet.polylineFactory).toHaveBeenCalledWith(
      route.path.map((point) => [point.latitude, point.longitude]),
      expect.anything(),
    );
    expect(leaflet.map.fitBounds).toHaveBeenCalled();
    // Inicio, parada de planta y parada de POI de la ruta.
    expect(leaflet.markerFactory).toHaveBeenCalledTimes(3);

    // Un dato de GPS posterior no debe arrancar el mapa hacia el usuario.
    leaflet.map.setView.mockClear();
    const onPosition = geo.watchPosition.mock.calls[0]?.[0] as ((p: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } }));
    expect(leaflet.map.setView).not.toHaveBeenCalled();

    // «Limpiar mapa» aparece como botón de solo icono y quita la capa.
    const clear = await screen.findByRole('button', { name: 'Limpiar mapa' });
    expect(clear.querySelector('svg')).toBeInTheDocument();
    expect(clear.textContent).toBe('');
    await userEvent.click(clear);

    await waitFor(() => expect(leaflet.layerGroup.remove).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Limpiar mapa' })).not.toBeInTheDocument();
  });

  it('la ruta sigue pintada al salir del mapa y volver a entrar', async () => {
    const route = {
      id: 9, name: 'Ruta persistente', theme: 'mixta', shape: 'circular', lengthCategory: 'corta',
      distanceMeters: 2100, durationSeconds: 1700,
      start: { latitude: 39.4699, longitude: -0.3763 },
      description: 'Para comprobar que no se pierde al cambiar de pestaña.',
      stopsCount: 1,
      stops: [{ kind: 'planta', id: 11, name: 'Naranjo', latitude: 39.4705, longitude: -0.3755, speciesId: 3 }],
      path: [
        { latitude: 39.4699, longitude: -0.3763 },
        { latitude: 39.4705, longitude: -0.3755 },
        { latitude: 39.4699, longitude: -0.3763 },
      ],
    };
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/routes/9')
        ? route
        : String(url).includes('/trees')
          ? { nextOffset: null, trees: [] }
          : [],
    })) as unknown as typeof fetch);

    const first = renderMap(<MapPage />, '/mapa?verRuta=9');
    expect(await screen.findByRole('button', { name: 'Limpiar mapa' })).toBeInTheDocument();
    first.unmount();

    // Sin el parámetro, al volver al mapa se recupera la última ruta pintada.
    renderMap(<MapPage />, '/mapa');
    expect(await screen.findByRole('button', { name: 'Limpiar mapa' })).toBeInTheDocument();
    expect(leaflet.polylineFactory).toHaveBeenCalled();
  });

  it('al tocar el mapa se contrae la ventana de explorar', () => {
    renderMap();
    const exploreBtn = screen.getByRole('button', { name: /explorar/i });
    expect(exploreBtn).toHaveAttribute('aria-expanded', 'false');

    // Abre la ventana de explorar
    fireEvent.click(exploreBtn);
    expect(exploreBtn).toHaveAttribute('aria-expanded', 'true');

    // Tocar el mapa contrae la ventana
    const mapClickHandler = leaflet.map.on.mock.calls.find(([event]) => event === 'click')?.[1] as (() => void) | undefined;
    expect(mapClickHandler).toBeDefined();
    act(() => {
      mapClickHandler?.();
    });
    expect(exploreBtn).toHaveAttribute('aria-expanded', 'false');
  });

  it('fuera de València, sin ejemplares cerca, el mapa no pinta plantas lejanas', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    // Posición fuera del término municipal: el inventario no cubre esa zona.
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.4372, longitude: -0.4653, accuracy: 25 } });
    });
    // Cercanas no devuelve nada; las globales sí.
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/trees/nearby')
        ? { center: { latitude: 39.4372, longitude: -0.4653 }, radius: 1000, returned: 0, limit: 100, language: 'es', trees: [] }
        : String(url).includes('/trees')
          ? { nextOffset: null, trees: [{ id: 1, speciesId: 5, displayName: 'Naranjo amargo', latitude: 39.47, longitude: -0.37 }] }
          : [],
    })) as unknown as typeof fetch);

    renderMap();
    await waitFor(() => expect(geo.watchPosition).toHaveBeenCalled());
    act(() => {
      (geo.watchPosition.mock.calls[0][0] as (position: unknown) => void)({
        coords: { latitude: 39.4372, longitude: -0.4653, accuracy: 25 },
      });
    });

    // Con GPS, solo se pintan las plantas dentro del círculo azul.
    await waitFor(() => expect(leaflet.circleFactory).toHaveBeenCalledWith(
      [39.4372, -0.4653], expect.objectContaining({ radius: 1000 })));
    expect(leaflet.markerFactory).not.toHaveBeenCalledWith(
      [39.47, -0.37], expect.objectContaining({ title: 'Naranjo amargo' }));
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('al entrar la ubicación se pintan solo las plantas del círculo azul', async () => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn(async () => ({ state: 'granted' })) },
    });
    geo.getCurrentPosition.mockImplementationOnce((success: (position: unknown) => void) => {
      success({ coords: { latitude: 39.48, longitude: -0.38, accuracy: 25 } });
    });
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/trees/nearby')
        ? {
            center: { latitude: 39.48, longitude: -0.38 }, radius: 10000, returned: 2,
            total: 2, limit: 20000, language: 'es',
            trees: [
              { id: 9, speciesId: 3, displayName: 'Almez', latitude: 39.4795, longitude: -0.3795, distance: 120 },
              { id: 10, speciesId: 4, displayName: 'Lejana', latitude: 39.6, longitude: -0.5, distance: 15000 },
            ],
          }
        : [],
    })) as unknown as typeof fetch);

    renderMap();
    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith(
      [39.4795, -0.3795], expect.objectContaining({ title: 'Almez' })));
    expect(leaflet.markerFactory).not.toHaveBeenCalledWith(
      [39.6, -0.5], expect.anything());
    // El círculo azul solo aparece con GPS.
    expect(leaflet.circleFactory).toHaveBeenCalledWith(
      [39.48, -0.38], expect.objectContaining({ radius: 1000 }));
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('agrupa en un marcador las plantas que están dentro de un parque', async () => {
    withoutGps();
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/trees')
        ? {
            nextOffset: null,
            trees: [
              { id: 1, speciesId: 5, displayName: 'Cidro', latitude: 39.4775, longitude: -0.3882, greenAreaId: 1 },
              { id: 2, speciesId: 6, displayName: 'Limonero', latitude: 39.4776, longitude: -0.3883, greenAreaId: 1 },
              { id: 3, speciesId: 7, displayName: 'Jacaranda', latitude: 39.47, longitude: -0.37, greenAreaId: null },
            ],
          }
        : [],
    })) as unknown as typeof fetch);

    renderMap();

    // Un solo marcador para las dos plantas del jardín, con su recuento real,
    // y la planta de calle sigue teniendo el suyo.
    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith(
      [39.4775, -0.3882], expect.objectContaining({ title: 'Jardín de las Hespérides: 69 ejemplares' })));
    expect(leaflet.markerFactory).toHaveBeenCalledWith([39.47, -0.37], expect.objectContaining({ title: 'Jacaranda' }));
    expect(leaflet.markerFactory).not.toHaveBeenCalledWith([39.4776, -0.3883], expect.anything());
  });

  it('al acercarse al parque se ven sus plantas una a una', async () => {
    withPosition();
    vi.mocked(fetch).mockImplementation((async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/trees')
        ? {
            nextOffset: null,
            trees: [{ id: 1, speciesId: 5, displayName: 'Cidro', latitude: 39.4775, longitude: -0.3882, greenAreaId: 1 }],
          }
        : [],
    })) as unknown as typeof fetch);

    renderMap();
    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith(
      [39.4775, -0.3882], expect.objectContaining({ title: 'Jardín de las Hespérides: 69 ejemplares' })));

    leaflet.map.getZoom.mockReturnValue(18);
    const zoomHandlers = leaflet.map.on.mock.calls.filter(([event]) => event === 'zoomend');
    act(() => {
      for (const [, handler] of zoomHandlers) (handler as () => void)();
    });

    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith(
      [39.4775, -0.3882], expect.objectContaining({ title: 'Cidro' })));
    leaflet.map.getZoom.mockReturnValue(15);
  });

  it('PA 3011: la capa de zonas verdes está apagada por defecto y se enciende y apaga con su botón', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    renderMap();
    const toggle = screen.getByRole('button', { name: 'Mostrar parques' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    // Las zonas se piden al abrir el mapa (hacen falta para agrupar por
    // parque), pero la capa no se dibuja hasta encender el interruptor.
    expect(greenAreas.add).not.toHaveBeenCalled();

    fireEvent.click(toggle);
    await waitFor(() => expect(greenAreas.add).toHaveBeenCalledTimes(1));
    expect(greenAreas.add.mock.calls[0]![0]).toBe(leaflet.map);
    const pressed = screen.getByRole('button', { name: 'Ocultar parques' });
    expect(pressed).toHaveAttribute('aria-pressed', 'true');
    // Sin parque elegido no se resalta ni se mueve el mapa.
    expect(greenAreas.layer.select).toHaveBeenLastCalledWith(null);
    expect(greenAreas.layer.fit).not.toHaveBeenCalled();

    fireEvent.click(pressed);
    await waitFor(() => expect(greenAreas.layer.remove).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Mostrar parques' })).toBeInTheDocument();
  });

  it('descarga offline: con una zona resaltada se ofrece descargarla desde el mapa', async () => {
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides');
    const button = await screen.findByRole('button', { name: 'Descargar zona jardin-de-las-hesperides' });
    expect(button).toHaveAttribute('data-bbox', '-0.389,39.477,-0.387,39.478');
    expect(button).toHaveAttribute('data-plants', '69');
  });

  it('descarga offline: sin zona resaltada no se ofrece ninguna descarga', async () => {
    renderMap(<MapPage />, '/mapa');
    await waitFor(() => expect(greenAreas.fetch).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /Descargar zona/ })).not.toBeInTheDocument();
  });

  it('PA 3011: ?zona= enciende la capa sola, resalta ese parque y encuadra el mapa en él', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides');
    await waitFor(() => expect(greenAreas.layer.select).toHaveBeenCalledWith('jardin-de-las-hesperides'));
    expect(greenAreas.layer.fit).toHaveBeenCalledWith('jardin-de-las-hesperides');
    const pressed = screen.getByRole('button', { name: 'Ocultar parques' });
    // Apagar la capa quita el resaltado del parque.
    fireEvent.click(pressed);
    await waitFor(() => expect(greenAreas.layer.remove).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Mostrar parques' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('al volver a encender la capa se vuelve a resaltar el parque que había elegido', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides');
    await waitFor(() => expect(greenAreas.layer.select).toHaveBeenCalledWith('jardin-de-las-hesperides'));
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar parques' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mostrar parques' })).toHaveAttribute('aria-pressed', 'false'));
    greenAreas.layer.select.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar parques' }));
    await waitFor(() => expect(greenAreas.layer.select).toHaveBeenCalledWith('jardin-de-las-hesperides'));
    expect(screen.getByRole('button', { name: 'Ocultar parques' })).toHaveAttribute('aria-pressed', 'true');
  });

  const zonePlantsResponse = (plants: Array<{ id: number; speciesId: number | null; displayName: string; latitude: number; longitude: number }>) =>
    (async (url: string) => ({
      ok: true,
      json: async () => String(url).includes('/plants')
        ? { groupSlug: 'jardin-de-las-hesperides', total: plants.length, returned: plants.length, nextOffset: null, plants: plants.map((plant) => ({ greenAreaId: 1, scientificName: null, commonName: null, ...plant })) }
        : { nextOffset: null, trees: [] },
    })) as unknown as typeof fetch;

  it('especie dentro de un parque: solo se ven los ejemplares de esa especie en el parque y se encuadran', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    vi.mocked(fetch).mockImplementation(zonePlantsResponse([
      { id: 1, speciesId: 5, displayName: 'Palmera datilera', latitude: 39.4771, longitude: -0.3881 },
      { id: 2, speciesId: 5, displayName: 'Palmera datilera', latitude: 39.4774, longitude: -0.3885 },
      { id: 3, speciesId: 8, displayName: 'Tamarisco', latitude: 39.4776, longitude: -0.3884 },
    ]));
    leaflet.map.fitBounds.mockClear();
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides&verEspecie=5');
    expect(await screen.findByText('Palmera datilera: 2 en este parque')).toBeInTheDocument();
    expect(String(vi.mocked(fetch).mock.calls.map((call) => call[0]).find((url) => String(url).includes('/plants')))).toContain('/green-areas/group/jardin-de-las-hesperides/plants');
    await waitFor(() => expect(leaflet.latLngBounds).toHaveBeenCalledWith([[39.4771, -0.3881], [39.4774, -0.3885]]));
    expect(leaflet.map.fitBounds).toHaveBeenCalled();
    // Con el filtro activo no se ofrece la descarga: el mapa queda limpio.
    expect(screen.queryByRole('button', { name: /Descargar zona/ })).not.toBeInTheDocument();
    // Quitar el filtro devuelve la tarjeta y el mapa normal del parque.
    fireEvent.click(screen.getByRole('button', { name: 'Quitar el filtro de especie' }));
    expect(screen.queryByText(/en este parque/)).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Descargar zona jardin-de-las-hesperides' })).toBeInTheDocument();
  });

  it('especie dentro de un parque: se ven los ejemplares uno a uno aunque el zoom sea de ciudad', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    vi.mocked(fetch).mockImplementation(zonePlantsResponse([
      { id: 1, speciesId: 5, displayName: 'Palmera datilera', latitude: 39.4771, longitude: -0.3881 },
      { id: 2, speciesId: 5, displayName: 'Palmera datilera', latitude: 39.4774, longitude: -0.3885 },
    ]));
    // Un parque grande obliga a encuadrar con poco zoom: no se agrupa en un marcador.
    leaflet.map.getZoom.mockReturnValue(15);
    leaflet.markerFactory.mockClear();
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides&verEspecie=5');
    expect(await screen.findByText('Palmera datilera: 2 en este parque')).toBeInTheDocument();
    await waitFor(() => expect(leaflet.markerFactory).toHaveBeenCalledWith(
      expect.anything(), expect.objectContaining({ title: expect.stringContaining('Palmera datilera') })));
    expect(leaflet.markerFactory).not.toHaveBeenCalledWith(
      expect.anything(), expect.objectContaining({ title: expect.stringContaining('ejemplares') }));
  });

  it('especie dentro de un parque: ocultar parques quita el contorno pero mantiene el filtro y no mueve el mapa', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    vi.mocked(fetch).mockImplementation(zonePlantsResponse([
      { id: 1, speciesId: 5, displayName: 'Palmera datilera', latitude: 39.4771, longitude: -0.3881 },
      { id: 2, speciesId: 5, displayName: 'Palmera datilera', latitude: 39.4774, longitude: -0.3885 },
    ]));
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides&verEspecie=5');
    expect(await screen.findByText('Palmera datilera: 2 en este parque')).toBeInTheDocument();
    await waitFor(() => expect(leaflet.map.fitBounds).toHaveBeenCalled());

    greenAreas.layer.remove.mockClear();
    leaflet.map.fitBounds.mockClear();
    leaflet.map.flyTo.mockClear();
    leaflet.map.setView.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar parques' }));
    await waitFor(() => expect(greenAreas.layer.remove).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Mostrar parques' })).toHaveAttribute('aria-pressed', 'false');
    // El filtro sigue y el encuadre no cambia.
    expect(screen.getByText('Palmera datilera: 2 en este parque')).toBeInTheDocument();
    expect(leaflet.map.fitBounds).not.toHaveBeenCalled();
    expect(leaflet.map.flyTo).not.toHaveBeenCalled();
    expect(leaflet.map.setView).not.toHaveBeenCalled();

    // Volver a mostrarlos devuelve el contorno sin perder el filtro.
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar parques' }));
    expect(await screen.findByRole('button', { name: 'Ocultar parques' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Palmera datilera: 2 en este parque')).toBeInTheDocument();
  });

  it('especie dentro de un parque: con los parques ocultos, quitar el filtro no vuelve a dibujarlos', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    vi.mocked(fetch).mockImplementation(zonePlantsResponse([
      { id: 1, speciesId: 5, displayName: 'Palmera datilera', latitude: 39.4771, longitude: -0.3881 },
    ]));
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides&verEspecie=5');
    expect(await screen.findByText('Palmera datilera: 1 en este parque')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar parques' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mostrar parques' })).toBeInTheDocument());
    greenAreas.add.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar el filtro de especie' }));
    expect(screen.queryByText(/en este parque/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mostrar parques' })).toHaveAttribute('aria-pressed', 'false');
    expect(greenAreas.add).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Descargar zona/ })).not.toBeInTheDocument();
  });

  it('especie dentro de un parque: avisa si el parque no tiene ejemplares de esa especie', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    vi.mocked(fetch).mockImplementation(zonePlantsResponse([
      { id: 3, speciesId: 8, displayName: 'Tamarisco', latitude: 39.4776, longitude: -0.3884 },
    ]));
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides&verEspecie=5');
    expect(await screen.findByText('No hay ejemplares registrados de esta especie en este parque.')).toBeInTheDocument();
  });

  it('especie dentro de un parque: avisa si no se pueden cargar los ejemplares', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    vi.mocked(fetch).mockImplementation((async () => { throw new Error('boom'); }) as unknown as typeof fetch);
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides&verEspecie=5');
    expect(await screen.findByText('No se pudieron cargar los ejemplares de este parque.')).toBeInTheDocument();
  });

  it('descarga offline: la tarjeta se puede cerrar y el aviso de descargado se puede quitar', async () => {
    renderMap(<MapPage />, '/mapa?zona=jardin-de-las-hesperides');
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar zona jardin-de-las-hesperides' }));
    expect(await screen.findByText('Descargado Jardín de las Hespérides')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(screen.queryByText('Descargado Jardín de las Hespérides')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar descarga' }));
    expect(screen.queryByRole('button', { name: /Descargar zona/ })).not.toBeInTheDocument();
  });

  it('PA 3011: tocar «Ver zona» en un contorno abre la ficha de esa zona verde', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    render(
      <MemoryRouter initialEntries={['/mapa']}>
        <Routes>
          <Route path="/mapa" element={<MapPage />} />
          <Route path="/zona/:grupo" element={<p>Ficha de zona</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar parques' }));
    await waitFor(() => expect(greenAreas.add).toHaveBeenCalled());
    const options = greenAreas.add.mock.calls[0]![2] as { onOpen: (group: string) => void; text: { open: string } };
    expect(options.text.open).toBe('Ver zona');
    act(() => options.onOpen('jardin-de-las-hesperides'));
    expect(await screen.findByText('Ficha de zona')).toBeInTheDocument();
  });

  it('avisa si no se pueden cargar las zonas verdes y el mapa sigue funcionando', async () => {
    geo.getCurrentPosition.mockImplementation(() => {});
    greenAreas.fetch.mockRejectedValue(new Error('sin red'));
    renderMap();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar parques' }));
    expect(await screen.findByText('No se pudieron cargar las zonas verdes.')).toBeInTheDocument();
    expect(greenAreas.add).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Buscar sitios en el mapa')).toBeInTheDocument();
    greenAreas.fetch.mockReset();
  });

  it('NM-20 PA3: muestra título, contador real y estados descubierta/activa/pendiente en el mapa', async () => {
    const hesperides = {
      id: 42,
      name: 'Jardín de las Hespérides',
      theme: 'botanica',
      shape: 'circular',
      lengthCategory: 'corta',
      distanceMeters: 1200,
      durationSeconds: 1200,
      start: { latitude: 39.477, longitude: -0.388 },
      description: 'Recorrido botánico.',
      stopsCount: 6,
      userId: 1,
      origin: 'Predeterminado',
      stops: [
        { kind: 'planta' as const, id: 101, name: 'Parada 1', latitude: 39.4771, longitude: -0.3881, speciesId: 1 },
        { kind: 'planta' as const, id: 102, name: 'Parada 2', latitude: 39.4772, longitude: -0.3882, speciesId: 2 },
        { kind: 'poi' as const, id: 103, name: 'Parada 3', latitude: 39.4773, longitude: -0.3883, speciesId: null },
        { kind: 'planta' as const, id: 104, name: 'Parada 4', latitude: 39.4774, longitude: -0.3884, speciesId: 4 },
        { kind: 'poi' as const, id: 105, name: 'Parada 5', latitude: 39.4775, longitude: -0.3885, speciesId: null },
        { kind: 'planta' as const, id: 106, name: 'Parada 6', latitude: 39.4776, longitude: -0.3886, speciesId: 6 },
      ],
      path: [
        { latitude: 39.477, longitude: -0.388 },
        { latitude: 39.4776, longitude: -0.3886 },
      ],
    };
    saveRouteProgress({
      routeId: 42,
      startedAt: 1700000000000,
      currentStop: 2,
      discoveredStopIds: [stopProgressId(hesperides.stops[0]!), stopProgressId(hesperides.stops[1]!)],
      completed: false,
    });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/42')
        ? { ok: true, json: async () => hesperides }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verRuta=42');

    expect(await screen.findByRole('heading', { name: 'Jardín de las Hespérides' })).toBeInTheDocument();
    expect(screen.getByText('6 paradas · 2/6 descubiertas')).toBeInTheDocument();
    expect(screen.getByText(/Siguiente parada: Parada 3/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reanudar ruta' })).toBeInTheDocument();

    const stopRoots = (leaflet.divIcon.mock.calls as unknown[][])
      .map((call) => (call[0] as { html?: unknown } | undefined)?.html)
      .filter((el): el is HTMLElement => el instanceof HTMLElement && el.classList.contains('route-stop'));
    expect(stopRoots.map((el) => el.dataset.state)).toEqual([
      'discovered', 'discovered', 'active', 'pending', 'pending', 'pending',
    ]);
    expect(stopRoots[0]?.querySelector('.route-stop__check')?.textContent).toBe('✓');
    expect(stopRoots[2]?.querySelector('.route-stop__check')).toBeNull();
  });

  it('NM-20 PA2: conserva el progreso tras cerrar y reabrir y «Reanudar ruta» centra sin reiniciar', async () => {
    const hesperides = {
      id: 42,
      name: 'Jardín de las Hespérides',
      theme: 'botanica',
      shape: 'circular',
      lengthCategory: 'corta',
      distanceMeters: 1200,
      durationSeconds: 1200,
      start: { latitude: 39.477, longitude: -0.388 },
      description: 'Recorrido botánico.',
      stopsCount: 6,
      userId: 1,
      origin: 'Predeterminado',
      stops: [
        { kind: 'planta' as const, id: 101, name: 'Parada 1', latitude: 39.4771, longitude: -0.3881, speciesId: 1 },
        { kind: 'planta' as const, id: 102, name: 'Parada 2', latitude: 39.4772, longitude: -0.3882, speciesId: 2 },
        { kind: 'poi' as const, id: 103, name: 'Parada 3', latitude: 39.4773, longitude: -0.3883, speciesId: null },
        { kind: 'planta' as const, id: 104, name: 'Parada 4', latitude: 39.485, longitude: -0.395, speciesId: 4 },
        { kind: 'poi' as const, id: 105, name: 'Parada 5', latitude: 39.486, longitude: -0.396, speciesId: null },
        { kind: 'planta' as const, id: 106, name: 'Parada 6', latitude: 39.487, longitude: -0.397, speciesId: 6 },
      ],
      path: [
        { latitude: 39.477, longitude: -0.388 },
        { latitude: 39.487, longitude: -0.397 },
      ],
    };
    saveRouteProgress({
      routeId: 42,
      startedAt: 1700000000000,
      currentStop: 3,
      discoveredStopIds: [
        stopProgressId(hesperides.stops[0]!),
        stopProgressId(hesperides.stops[1]!),
        stopProgressId(hesperides.stops[2]!),
      ],
      completed: false,
    });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/42')
        ? { ok: true, json: async () => hesperides }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    // Simula reapertura tras cierre completo (sin memoria en paintedRoute ni ?verRuta=).
    const first = renderMap(<MapPage />, '/mapa?verRuta=42');
    expect(await screen.findByText('6 paradas · 3/6 descubiertas')).toBeInTheDocument();
    first.unmount();
    clearPaintedRoute();

    renderMap(<MapPage />, '/mapa');
    expect(await screen.findByText('6 paradas · 3/6 descubiertas')).toBeInTheDocument();

    // Sin GPS recibido, «Reanudar ruta» centra en la siguiente parada pendiente (parada 4).
    leaflet.map.setView.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Reanudar ruta' }));
    expect(leaflet.map.setView).toHaveBeenCalledWith([39.485, -0.395], 16, { animate: true });
    expect(screen.getByText('6 paradas · 3/6 descubiertas')).toBeInTheDocument();

    // Con ubicación GPS disponible, «Reanudar ruta» centra en el usuario sin reiniciar.
    const onPosition = geo.watchPosition.mock.calls.at(-1)?.[0] as ((p: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.46, longitude: -0.36, accuracy: 15 } }));
    leaflet.map.setView.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Reanudar ruta' }));
    expect(leaflet.map.setView).toHaveBeenCalledWith([39.46, -0.36], 16, { animate: true });
    expect(loadRouteProgress(42)?.discoveredStopIds).toHaveLength(3);
  });

  it('NM-20 PA1 y pérdida de señal: descubre la última parada, muestra enhorabuena y avisa sin perder progreso si falla el GPS', async () => {
    const hesperides = {
      id: 42,
      name: 'Jardín de las Hespérides',
      theme: 'botanica',
      shape: 'circular',
      lengthCategory: 'corta',
      distanceMeters: 1200,
      durationSeconds: 1200,
      start: { latitude: 39.477, longitude: -0.388 },
      description: 'Recorrido botánico.',
      stopsCount: 6,
      userId: 1,
      origin: 'Predeterminado',
      stops: [
        { kind: 'planta' as const, id: 101, name: 'Parada 1', latitude: 39.471, longitude: -0.381, speciesId: 1 },
        { kind: 'planta' as const, id: 102, name: 'Parada 2', latitude: 39.472, longitude: -0.382, speciesId: 2 },
        { kind: 'poi' as const, id: 103, name: 'Parada 3', latitude: 39.473, longitude: -0.383, speciesId: null },
        { kind: 'planta' as const, id: 104, name: 'Parada 4', latitude: 39.474, longitude: -0.384, speciesId: 4 },
        { kind: 'poi' as const, id: 105, name: 'Parada 5', latitude: 39.475, longitude: -0.385, speciesId: null },
        { kind: 'planta' as const, id: 106, name: 'Parada 6', latitude: 39.479, longitude: -0.389, speciesId: 6 },
      ],
      path: [
        { latitude: 39.471, longitude: -0.381 },
        { latitude: 39.479, longitude: -0.389 },
      ],
    };
    saveRouteProgress({
      routeId: 42,
      startedAt: 1700000000000,
      currentStop: 5,
      discoveredStopIds: hesperides.stops.slice(0, 5).map(stopProgressId),
      completed: false,
    });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/42')
        ? { ok: true, json: async () => hesperides }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verRuta=42');
    expect(await screen.findByText('6 paradas · 5/6 descubiertas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reanudar ruta' })).toBeInTheDocument();

    const fitCallsBefore = leaflet.map.fitBounds.mock.calls.length;
    const onPosition = geo.watchPosition.mock.calls[0]?.[0] as ((p: unknown) => void) | undefined;
    const onError = geo.watchPosition.mock.calls[0]?.[1] as ((e: unknown) => void) | undefined;

    // Pérdida de señal GPS: aparece el aviso y el progreso se conserva intacto.
    act(() => onError?.({ code: 2, message: 'Position unavailable' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Señal GPS perdida');
    expect(screen.getByText('6 paradas · 5/6 descubiertas')).toBeInTheDocument();

    // Al recuperarse el GPS en la parada 6, desaparece el aviso y se completa la ruta.
    act(() => onPosition?.({ coords: { latitude: 39.479, longitude: -0.389, accuracy: 10 } }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('6 paradas · 6/6 descubiertas')).toBeInTheDocument();
    expect(screen.getByText('¡Enhorabuena! ¡Has llegado hasta el final de la ruta!')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reanudar ruta' })).not.toBeInTheDocument();
    expect(loadRouteProgress(42)?.completed).toBe(true);
    // El progreso no debe reencuadrar ni perder el zoom actual del mapa.
    expect(leaflet.map.fitBounds).toHaveBeenCalledTimes(fitCallsBefore);
  });

  it('NM-20: tras completar, el aviso es multilínea sobre la barra inferior y a los 10 s termina la sesión activa conservando completed', async () => {
    const monumentos = {
      id: 2,
      name: 'Monumentos del casco antiguo',
      theme: 'cultural',
      shape: 'lineal',
      lengthCategory: 'corta',
      distanceMeters: 2300,
      durationSeconds: 1900,
      start: { latitude: 39.471, longitude: -0.376 },
      description: 'Recorrido cultural.',
      stopsCount: 5,
      userId: 1,
      origin: 'Predeterminado',
      stops: [
        { kind: 'poi' as const, id: 201, name: 'Parada 1', latitude: 39.471, longitude: -0.376, speciesId: null },
        { kind: 'poi' as const, id: 202, name: 'Parada 2', latitude: 39.472, longitude: -0.377, speciesId: null },
        { kind: 'poi' as const, id: 203, name: 'Parada 3', latitude: 39.473, longitude: -0.378, speciesId: null },
        { kind: 'poi' as const, id: 204, name: 'Parada 4', latitude: 39.474, longitude: -0.379, speciesId: null },
        { kind: 'poi' as const, id: 205, name: 'Parada 5', latitude: 39.479, longitude: -0.385, speciesId: null },
      ],
      path: [
        { latitude: 39.471, longitude: -0.376 },
        { latitude: 39.479, longitude: -0.385 },
      ],
    };
    saveRouteProgress({
      routeId: 2,
      startedAt: 1700000000000,
      currentStop: 4,
      discoveredStopIds: monumentos.stops.slice(0, 4).map(stopProgressId),
      completed: false,
    });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/2')
        ? { ok: true, json: async () => monumentos }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    vi.useFakeTimers();
    try {
      const view = renderMap(<MapPage />, '/mapa?verRuta=2');
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(screen.getByText('5 paradas · 4/5 descubiertas')).toBeInTheDocument();

      // Llega a la parada 5 por GPS: completa la ruta y arranca el temporizador de 10 s.
      const onPosition = geo.watchPosition.mock.calls[0]?.[0] as ((p: unknown) => void) | undefined;
      act(() => onPosition?.({ coords: { latitude: 39.479, longitude: -0.385, accuracy: 10 } }));

      const banner = screen.getByText('¡Enhorabuena! ¡Has llegado hasta el final de la ruta!');
      expect(banner).toBeInTheDocument();
      expect(banner.className).toContain('whitespace-normal');
      expect(banner.parentElement?.className).toContain('z-[1110]');

      // A los 9,9 s sigue visible.
      act(() => { vi.advanceTimersByTime(9_900); });
      expect(screen.getByText('¡Enhorabuena! ¡Has llegado hasta el final de la ruta!')).toBeInTheDocument();
      expect(screen.getByText('5 paradas · 5/5 descubiertas')).toBeInTheDocument();

      // Al cumplir los 10 s termina la sesión activa: borra naturemaps:activeRoute,
      // conserva completed:true en el mapa de progreso y limpia UI/ruta pintada.
      act(() => { vi.advanceTimersByTime(100); });
      expect(screen.queryByText('¡Enhorabuena! ¡Has llegado hasta el final de la ruta!')).not.toBeInTheDocument();
      expect(screen.queryByText('5 paradas · 5/5 descubiertas')).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Monumentos del casco antiguo' })).not.toBeInTheDocument();
      expect(getPaintedRoute()).toBeNull();
      expect(loadActiveRouteProgress()).toBeNull();
      expect(loadApproachingRouteId()).toBeNull();
      expect(loadRouteProgress(2)?.completed).toBe(true);
      expect(loadRouteProgress(2)?.discoveredStopIds).toHaveLength(5);

      // Al reabrir la ruta en el mapa ya terminada no se reactiva el seguimiento.
      view.unmount();
      renderMap(<MapPage />, '/mapa?verRuta=2');
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(screen.queryByRole('button', { name: 'Reanudar ruta' })).not.toBeInTheDocument();
      expect(screen.queryByText('5 paradas · 5/5 descubiertas')).not.toBeInTheDocument();
      expect(screen.queryByText('¡Enhorabuena! ¡Has llegado hasta el final de la ruta!')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('NM-20: el temporizador de 10 s se cancela al reiniciar o desmontar', async () => {
    const monumentos = {
      id: 2,
      name: 'Monumentos del casco antiguo',
      theme: 'cultural',
      shape: 'lineal',
      lengthCategory: 'corta',
      distanceMeters: 2300,
      durationSeconds: 1900,
      start: { latitude: 39.471, longitude: -0.376 },
      description: 'Recorrido cultural.',
      stopsCount: 1,
      userId: 1,
      origin: 'Predeterminado',
      stops: [
        { kind: 'poi' as const, id: 201, name: 'Parada 1', latitude: 39.471, longitude: -0.376, speciesId: null },
      ],
      path: [
        { latitude: 39.471, longitude: -0.376 },
        { latitude: 39.472, longitude: -0.377 },
      ],
    };
    saveRouteProgress({
      routeId: 2,
      startedAt: 1700000000000,
      currentStop: 1,
      discoveredStopIds: [stopProgressId(monumentos.stops[0]!)],
      completed: true,
    });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/2')
        ? { ok: true, json: async () => monumentos }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    vi.useFakeTimers();
    try {
      const view = renderMap(<MapPage />, '/mapa?verRuta=2');
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(screen.getByText('¡Enhorabuena! ¡Has llegado hasta el final de la ruta!')).toBeInTheDocument();

      // Reiniciar antes de los 10 s cancela el cierre automático y mantiene el seguimiento visible.
      act(() => { startRouteProgress(2); });
      act(() => { vi.advanceTimersByTime(10_000); });
      expect(screen.getByText('1 paradas · 0/1 descubiertas')).toBeInTheDocument();
      expect(getPaintedRoute()).toBe(2);

      // Desmontar con timer pendiente no dispara actualizaciones tardías.
      view.unmount();
      act(() => { vi.advanceTimersByTime(10_000); });
    } finally {
      vi.useRealTimers();
    }
  });

  it('NM-20: «Ir a la ruta» conserva verRuta+irAlInicio y la traza bajo StrictMode sin arrancar antes de 50 m', async () => {
    const monumentos = {
      id: 2,
      name: 'Monumentos del casco antiguo',
      theme: 'cultural',
      shape: 'lineal',
      lengthCategory: 'corta',
      distanceMeters: 2300,
      durationSeconds: 1900,
      start: { latitude: 39.471, longitude: -0.376 },
      description: 'Recorrido cultural.',
      stopsCount: 5,
      userId: 1,
      origin: 'Predeterminado',
      stops: [
        { kind: 'poi' as const, id: 201, name: 'Parada 1', latitude: 39.471, longitude: -0.376, speciesId: null },
        { kind: 'poi' as const, id: 202, name: 'Parada 2', latitude: 39.473, longitude: -0.378, speciesId: null },
      ],
      path: [
        { latitude: 39.471, longitude: -0.376 },
        { latitude: 39.473, longitude: -0.378 },
      ],
    };
    const access = {
      distanceMeters: 150,
      durationSeconds: 110,
      start: monumentos.start,
      path: [
        { latitude: 39.4722, longitude: -0.376 },
        { latitude: 39.471, longitude: -0.376 },
      ],
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/routes/2/directions')) return { ok: true, json: async () => access };
      if (String(url).includes('/routes/2')) return { ok: true, json: async () => monumentos };
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    // Usuario a ~133 m (> 50 m) de la primera parada.
    withPosition(39.4722, -0.376);
    let currentSearch = '';
    function LocationProbe() {
      currentSearch = useLocation().search;
      return null;
    }

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/mapa?verRuta=2&irAlInicio=1']}>
          <LocationProbe />
          <MapPage />
        </MemoryRouter>
      </StrictMode>,
    );

    expect(await screen.findByText(/Hasta el inicio:/)).toBeInTheDocument();
    expect(currentSearch).toBe('?verRuta=2&irAlInicio=1');
    expect(loadApproachingRouteId()).toBe(2);
    expect(getPaintedRoute()).toBe(2);
    expect(leaflet.polylineFactory).toHaveBeenCalledWith(
      access.path.map((p) => [p.latitude, p.longitude]),
      expect.objectContaining({ dashArray: '6 6' }),
    );
    await waitFor(() => {
      expect(leaflet.polylineFactory).toHaveBeenCalledWith(
        monumentos.path.map((p) => [p.latitude, p.longitude]),
        expect.not.objectContaining({ dashArray: '6 6' }),
      );
    });
    // A > 50 m no arranca todavía.
    expect(loadActiveRouteProgress()).toBeNull();
    expect(screen.queryByText(/descubiertas/)).not.toBeInTheDocument();
  });

  it('NM-20: «Ir a la ruta» autoarranca de forma idempotente al acercarse a ≤ 50 m de la primera parada', async () => {
    const monumentos = {
      id: 2,
      name: 'Monumentos del casco antiguo',
      theme: 'cultural',
      shape: 'lineal',
      lengthCategory: 'corta',
      distanceMeters: 2300,
      durationSeconds: 1900,
      start: { latitude: 39.471, longitude: -0.376 },
      description: 'Recorrido cultural.',
      stopsCount: 5,
      userId: 1,
      origin: 'Predeterminado',
      stops: [
        { kind: 'poi' as const, id: 201, name: 'Parada 1', latitude: 39.471, longitude: -0.376, speciesId: null },
        { kind: 'poi' as const, id: 202, name: 'Parada 2', latitude: 39.473, longitude: -0.378, speciesId: null },
        { kind: 'poi' as const, id: 203, name: 'Parada 3', latitude: 39.474, longitude: -0.379, speciesId: null },
        { kind: 'poi' as const, id: 204, name: 'Parada 4', latitude: 39.475, longitude: -0.38, speciesId: null },
        { kind: 'poi' as const, id: 205, name: 'Parada 5', latitude: 39.476, longitude: -0.381, speciesId: null },
      ],
      path: [
        { latitude: 39.471, longitude: -0.376 },
        { latitude: 39.476, longitude: -0.381 },
      ],
    };
    const access = {
      distanceMeters: 150,
      durationSeconds: 110,
      start: monumentos.start,
      path: [
        { latitude: 39.4722, longitude: -0.376 },
        { latitude: 39.471, longitude: -0.376 },
      ],
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/routes/2/directions')) return { ok: true, json: async () => access };
      if (String(url).includes('/routes/2')) return { ok: true, json: async () => monumentos };
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    withPosition(39.4722, -0.376);
    let currentSearch = '';
    function LocationProbe() {
      currentSearch = useLocation().search;
      return null;
    }

    render(
      <MemoryRouter initialEntries={['/mapa?verRuta=2&irAlInicio=1']}>
        <LocationProbe />
        <MapPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Hasta el inicio:/)).toBeInTheDocument();
    expect(loadActiveRouteProgress()).toBeNull();

    // Llega dentro de 50 m de la primera parada: autoarranca sin pulsar botón.
    const onPosition = geo.watchPosition.mock.calls[0]?.[0] as ((p: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.4711, longitude: -0.376, accuracy: 10 } }));

    expect(await screen.findByText('5 paradas · 1/5 descubiertas')).toBeInTheDocument();
    expect(screen.queryByText(/Hasta el inicio:/)).not.toBeInTheDocument();
    expect(currentSearch).toBe('?verRuta=2');
    expect(loadApproachingRouteId()).toBeNull();

    const started = loadActiveRouteProgress();
    expect(started?.routeId).toBe(2);
    expect(started?.discoveredStopIds).toEqual(['poi-201']);

    // Segunda lectura GPS dentro de 50 m: no reinicia startedAt ni duplica arranque.
    act(() => onPosition?.({ coords: { latitude: 39.471, longitude: -0.376, accuracy: 8 } }));
    const afterSecondGps = loadActiveRouteProgress();
    expect(afterSecondGps?.startedAt).toBe(started?.startedAt);
    expect(afterSecondGps?.discoveredStopIds).toEqual(['poi-201']);
  });

  it('NM-20: «Ir a la ruta» no reactiva seguimiento automático en una ruta ya terminada', async () => {
    const monumentos = {
      id: 2,
      name: 'Monumentos del casco antiguo',
      theme: 'cultural',
      shape: 'lineal',
      lengthCategory: 'corta',
      distanceMeters: 2300,
      durationSeconds: 1900,
      start: { latitude: 39.471, longitude: -0.376 },
      description: 'Recorrido cultural.',
      stopsCount: 1,
      userId: 1,
      origin: 'Predeterminado',
      stops: [
        { kind: 'poi' as const, id: 201, name: 'Parada 1', latitude: 39.471, longitude: -0.376, speciesId: null },
      ],
      path: [
        { latitude: 39.471, longitude: -0.376 },
        { latitude: 39.472, longitude: -0.377 },
      ],
    };
    saveRouteProgress({
      routeId: 2,
      startedAt: 1700000000000,
      currentStop: 1,
      discoveredStopIds: [stopProgressId(monumentos.stops[0]!)],
      completed: true,
    });
    finishRouteProgress(2);

    const access = {
      distanceMeters: 20,
      durationSeconds: 15,
      start: monumentos.start,
      path: [
        { latitude: 39.471, longitude: -0.376 },
        { latitude: 39.4711, longitude: -0.376 },
      ],
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/routes/2/directions')) return { ok: true, json: async () => access };
      if (String(url).includes('/routes/2')) return { ok: true, json: async () => monumentos };
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    withPosition(39.471, -0.376);
    renderMap(<MapPage />, '/mapa?verRuta=2&irAlInicio=1');

    expect(await screen.findByText(/Hasta el inicio:/)).toBeInTheDocument();
    const onPosition = geo.watchPosition.mock.calls[0]?.[0] as ((p: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.471, longitude: -0.376, accuracy: 8 } }));

    expect(loadActiveRouteProgress()).toBeNull();
    expect(loadRouteProgress(2)?.completed).toBe(true);
    expect(screen.queryByRole('button', { name: 'Reanudar ruta' })).not.toBeInTheDocument();
    expect(screen.queryByText(/descubiertas/)).not.toBeInTheDocument();
  });

  it('NM-20: cancelar explícitamente con «Limpiar mapa» conserva el progreso parcial sin sesión activa', async () => {
    const monumentos = {
      id: 2,
      name: 'Monumentos del casco antiguo',
      theme: 'cultural',
      shape: 'lineal',
      lengthCategory: 'corta',
      distanceMeters: 2300,
      durationSeconds: 1900,
      start: { latitude: 39.471, longitude: -0.376 },
      description: 'Recorrido cultural.',
      stopsCount: 5,
      userId: 1,
      origin: 'Predeterminado',
      stops: [
        { kind: 'poi' as const, id: 201, name: 'Parada 1', latitude: 39.471, longitude: -0.376, speciesId: null },
        { kind: 'poi' as const, id: 202, name: 'Parada 2', latitude: 39.472, longitude: -0.377, speciesId: null },
        { kind: 'poi' as const, id: 203, name: 'Parada 3', latitude: 39.473, longitude: -0.378, speciesId: null },
        { kind: 'poi' as const, id: 204, name: 'Parada 4', latitude: 39.474, longitude: -0.379, speciesId: null },
        { kind: 'poi' as const, id: 205, name: 'Parada 5', latitude: 39.475, longitude: -0.38, speciesId: null },
      ],
      path: [
        { latitude: 39.471, longitude: -0.376 },
        { latitude: 39.475, longitude: -0.38 },
      ],
    };
    saveRouteProgress({
      routeId: 2,
      startedAt: 1700000000000,
      currentStop: 2,
      discoveredStopIds: [stopProgressId(monumentos.stops[0]!), stopProgressId(monumentos.stops[1]!)],
      completed: false,
    });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/2')
        ? { ok: true, json: async () => monumentos }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verRuta=2');
    expect(await screen.findByText('5 paradas · 2/5 descubiertas')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Limpiar mapa' }));
    expect(loadActiveRouteProgress()).toBeNull();
    expect(loadApproachingRouteId()).toBeNull();
    expect(loadRouteProgress(2)?.completed).toBe(false);
    expect(loadRouteProgress(2)?.discoveredStopIds).toEqual(['poi-201', 'poi-202']);
    expect(getPaintedRoute()).toBeNull();
  });

  const sampleRoute2 = {
    id: 2,
    name: 'Monumentos del casco antiguo',
    theme: 'cultural' as const,
    shape: 'lineal' as const,
    lengthCategory: 'corta' as const,
    distanceMeters: 2300,
    durationSeconds: 1900,
    start: { latitude: 39.471, longitude: -0.376 },
    description: 'Recorrido cultural.',
    stopsCount: 2,
    userId: 1,
    origin: 'Predeterminado' as const,
    stops: [
      { kind: 'poi' as const, id: 201, name: 'Parada 1', latitude: 39.471, longitude: -0.376, speciesId: null },
      { kind: 'poi' as const, id: 202, name: 'Parada 2', latitude: 39.485, longitude: -0.395, speciesId: null },
    ],
    path: [
      { latitude: 39.471, longitude: -0.376 },
      { latitude: 39.485, longitude: -0.395 },
    ],
  };

  it('NM-20: al completar y desmontar antes de 10 s limpia sesión y ruta pintada y al remontar /mapa no la reactiva', async () => {
    saveRouteProgress({
      routeId: 2,
      startedAt: 1700000000000,
      currentStop: 1,
      discoveredStopIds: [stopProgressId(sampleRoute2.stops[0]!)],
      completed: false,
    });
    const fetchMock = vi.fn(async (url: string) => (
      String(url).includes('/routes/2')
        ? { ok: true, json: async () => sampleRoute2 }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    ));
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);

    vi.useFakeTimers();
    try {
      const view = renderMap(<MapPage />, '/mapa?verRuta=2');
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(screen.getByText('2 paradas · 1/2 descubiertas')).toBeInTheDocument();

      const onPosition = geo.watchPosition.mock.calls[0]?.[0] as ((p: unknown) => void) | undefined;
      act(() => onPosition?.({ coords: { latitude: 39.485, longitude: -0.395, accuracy: 10 } }));

      expect(screen.getByText('¡Enhorabuena! ¡Has llegado hasta el final de la ruta!')).toBeInTheDocument();
      expect(loadActiveRouteProgress()).toBeNull();
      expect(loadRouteProgress(2)?.completed).toBe(true);

      view.unmount();
      expect(getPaintedRoute()).toBeNull();
      act(() => { vi.advanceTimersByTime(10_000); });

      fetchMock.mockClear();
      renderMap(<MapPage />, '/mapa');
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(getPaintedRoute()).toBeNull();
      expect(loadActiveRouteProgress()).toBeNull();
      expect(screen.queryByRole('heading', { name: sampleRoute2.name })).not.toBeInTheDocument();
      expect(screen.queryByText('¡Enhorabuena! ¡Has llegado hasta el final de la ruta!')).not.toBeInTheDocument();
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/routes/2'))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('NM-20: abrir ?verRuta=2&irAlInicio=1 en una ruta ya completada no marca approachingRouteId', async () => {
    saveRouteProgress({
      routeId: 2,
      startedAt: 1700000000000,
      currentStop: 2,
      discoveredStopIds: sampleRoute2.stops.map(stopProgressId),
      completed: true,
    });
    finishRouteProgress(2);

    const access = {
      distanceMeters: 150,
      durationSeconds: 110,
      start: sampleRoute2.start,
      path: [
        { latitude: 39.4722, longitude: -0.376 },
        { latitude: 39.471, longitude: -0.376 },
      ],
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/routes/2/directions')) return { ok: true, json: async () => access };
      if (String(url).includes('/routes/2')) return { ok: true, json: async () => sampleRoute2 };
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    withPosition(39.4722, -0.376);
    renderMap(<MapPage />, '/mapa?verRuta=2&irAlInicio=1');

    expect(await screen.findByText(/Hasta el inicio:/)).toBeInTheDocument();
    expect(loadApproachingRouteId()).toBeNull();
  });

  it('NM-20: con señal GPS perdida, «Reanudar ruta» centra en nextStop y no en la posición obsoleta', async () => {
    saveRouteProgress({
      routeId: 2,
      startedAt: 1700000000000,
      currentStop: 1,
      discoveredStopIds: [stopProgressId(sampleRoute2.stops[0]!)],
      completed: false,
    });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/2')
        ? { ok: true, json: async () => sampleRoute2 }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verRuta=2');
    expect(await screen.findByText('2 paradas · 1/2 descubiertas')).toBeInTheDocument();

    const onPosition = geo.watchPosition.mock.calls[0]?.[0] as ((p: unknown) => void) | undefined;
    const onError = geo.watchPosition.mock.calls[0]?.[1] as ((e: unknown) => void) | undefined;
    act(() => onPosition?.({ coords: { latitude: 39.46, longitude: -0.36, accuracy: 15 } }));
    act(() => onError?.({ code: 2, message: 'Position unavailable' }));

    leaflet.map.setView.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Reanudar ruta' }));
    expect(leaflet.map.setView).toHaveBeenCalledWith([39.485, -0.395], 16, { animate: true });
  });

  it('NM-20: durante «Ir a la ruta», un error de watchPosition muestra el aviso de señal GPS perdida', async () => {
    const access = {
      distanceMeters: 150,
      durationSeconds: 110,
      start: sampleRoute2.start,
      path: [
        { latitude: 39.4722, longitude: -0.376 },
        { latitude: 39.471, longitude: -0.376 },
      ],
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/routes/2/directions')) return { ok: true, json: async () => access };
      if (String(url).includes('/routes/2')) return { ok: true, json: async () => sampleRoute2 };
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    withPosition(39.4722, -0.376);
    renderMap(<MapPage />, '/mapa?verRuta=2&irAlInicio=1');
    expect(await screen.findByText(/Hasta el inicio:/)).toBeInTheDocument();

    const onError = geo.watchPosition.mock.calls[0]?.[1] as ((e: unknown) => void) | undefined;
    act(() => onError?.({ code: 2, message: 'Position unavailable' }));

    expect(screen.getByRole('alert')).toHaveTextContent(dictionaries.es['map.signalLost']);
  });

  it('NM-20: si fetchRouteDetail falla con error de red, muestra la alerta de error de carga', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/routes/2')) throw new Error('Network error');
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    renderMap(<MapPage />, '/mapa?verRuta=2');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cargar las rutas. Comprueba tu conexión e inténtalo de nuevo.',
    );
  });

  it('NM-20: en Opción A, «Reanudar ruta» y «Cargando plantas…» se apilan arriba dejando libre «Explorar cerca»', async () => {
    saveRouteProgress({
      routeId: 2,
      startedAt: 1700000000000,
      currentStop: 1,
      discoveredStopIds: [stopProgressId(sampleRoute2.stops[0]!)],
      completed: false,
    });
    let releasePlants!: () => void;
    const plantsPending = new Promise<void>((resolve) => { releasePlants = resolve; });
    Object.defineProperty(navigator, 'permissions', {
      value: { query: vi.fn().mockResolvedValue({ state: 'granted', onchange: null }) },
      configurable: true,
    });
    geo.getCurrentPosition.mockImplementation((ok: (p: unknown) => void) => {
      ok({ coords: { latitude: 39.471, longitude: -0.376, accuracy: 10 } });
    });

    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const target = new URL(String(url));
      if (target.pathname.includes('/routes/2')) return { ok: true, json: async () => sampleRoute2 };
      if (target.pathname.includes('/trees/nearby')) {
        const offset = Number(target.searchParams.get('offset') ?? 0);
        if (offset === 1) await plantsPending;
        return {
          ok: true,
          json: async () => ({
            center: { latitude: 39.471, longitude: -0.376 },
            radius: 1000,
            returned: offset < 2 ? 1 : 0,
            total: 2,
            limit: 20000,
            language: 'es',
            trees: offset < 2 ? [{ id: offset + 1, speciesId: 3, displayName: 'Almez', latitude: 39.4795, longitude: -0.3795, distance: 10 }] : [],
          }),
        };
      }
      return { ok: true, json: async () => ({ nextOffset: null, trees: [] }) };
    }) as unknown as typeof fetch);

    const { unmount } = renderMap(<MapPage />, '/mapa?verRuta=2');
    const stack = await screen.findByTestId('map-route-top-stack');
    const resumeBtn = await within(stack).findByRole('button', { name: 'Reanudar ruta' });
    const loadingBtn = await within(stack).findByRole('button', { name: /Cargando plantas/ });
    const exploreBtn = screen.getByRole('button', { name: /Explorar cerca/ });

    expect(stack).toHaveClass('flex-col');
    expect(stack).toContainElement(resumeBtn);
    expect(stack).toContainElement(loadingBtn);
    expect(stack).not.toContainElement(exploreBtn);
    expect(exploreBtn).toBeVisible();

    releasePlants();
    await waitFor(() => expect(screen.queryByRole('button', { name: /Cargando plantas/ })).not.toBeInTheDocument(), { timeout: 5000 });
    unmount();
    delete (navigator as unknown as { permissions?: unknown }).permissions;
  });

  it('NM-20: resumeRoute respeta prefers-reduced-motion desactivando animate en setView', async () => {
    saveRouteProgress({
      routeId: 2,
      startedAt: 1700000000000,
      currentStop: 1,
      discoveredStopIds: [stopProgressId(sampleRoute2.stops[0]!)],
      completed: false,
    });
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/routes/2')
        ? { ok: true, json: async () => sampleRoute2 }
        : { ok: true, json: async () => ({ nextOffset: null, trees: [] }) }
    )) as unknown as typeof fetch);

    try {
      renderMap(<MapPage />, '/mapa?verRuta=2');
      await screen.findByRole('button', { name: 'Reanudar ruta' });
      leaflet.map.setView.mockClear();

      await userEvent.click(screen.getByRole('button', { name: 'Reanudar ruta' }));
      expect(leaflet.map.setView).toHaveBeenCalledWith(
        [sampleRoute2.stops[1]!.latitude, sampleRoute2.stops[1]!.longitude],
        16,
        { animate: false },
      );
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
