import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowLeft, ChevronDown, ChevronUp, Heart, Landmark, Leaf, LocateFixed, MapPinOff, Search, Sprout, Trash2, Trees, X } from 'lucide-react';
import { useApp } from '../../context/useApp';
import { useSavedItems } from '../../hooks/useSavedItems';
import { poiItemKey } from '../../services/savedItems';
import { LocationPermissionPrompt, useLocationPermission } from '../../components/Location';
import { formatDistance, formatDuration, repairTextEncoding } from '../../i18n/format';
import {
  effectiveNearbyRadius,
  fetchNearbyTrees,
  NEARBY_RADIUS_MAX,
  NEARBY_RADIUS_MIN,
  NEARBY_RADIUS_STEP,
  readNearbyRadius,
  saveNearbyRadius,
  saveNearbyTreesCache,
} from '../../services/nearby';
import { RouteUnavailableOfflineError, fetchRouteAccess, fetchRouteDetail } from '../../services/routes';
import type { RouteAccess, RouteDetail } from '../../services/routes';
import {
  ROUTE_PROGRESS_EVENT,
  cancelRouteProgress,
  deriveRouteProgress,
  finishRouteProgress,
  loadActiveRouteProgress,
  loadApproachingRouteId,
  loadRouteProgress,
  markStopsDiscovered,
  saveRouteProgress,
  setApproachingRouteId,
  startRouteProgress,
} from '../../services/routeProgress';
import type { RouteProgress, StopProgressState } from '../../services/routeProgress';
import { commonNameFor, findSpeciesIndexByScientificName, getSpeciesDetail, getSpeciesList, getSpeciesLocations } from '../../services/ficha';
import { groupNearbyPlants, metersBetween } from '../../services/plantGroups';
import type { GroupArea, GroupedPlants } from '../../services/plantGroups';
import { groupOffThread } from './groupOffThread';
import { clearPaintedRoute, getPaintedRoute, setPaintedRoute } from './paintedRoute';
import type { PlantPin } from '../../types/plant';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { fetchGreenAreaPlants, fetchGreenAreas } from '../../services/greenAreas';
import { fetchNearbyPois } from '../../services/pois';
import { fetchSponsors } from '../../services/sponsors';
import { addGreenAreasLayer } from './greenAreasLayer';
import { addOfflineTileLayer } from './offlineTileLayer';
import { OfflineSavedToast, OfflineZoneCard } from '../../components/OfflineZone';
import type { GreenAreasLayer } from './greenAreasLayer';
import { readDiscoveredZones, subscribeDiscoveredZones } from '../Adventure/discoveredZones';
import { addParkMarkers, clusterPlantsByPark } from './parkClusters';
import type { GreenArea } from '../../types/greenArea';
import { addPlantMarkersProgressively } from './plantMarkers';
import { addRouteOverlay, createSponsorStopIcon, fitRouteBounds, routeStopToPlantPin } from './routeOverlay';

const VALENCIA: Coordinates = { latitude: 39.4699, longitude: -0.3763 };
// Páginas grandes: con 67k plantas, 5k por página son 14 viajes y ~10 s;
// 20k son 4 viajes y ~5 s, con 4 pasos reales para el anillo.
const NEARBY_PAGE_SIZE = 20000;
// Muestreo del mapa: se cargan todas las plantas del radio, pero solo se pintan
// las visibles y se agrupan hasta no pasar de este número de marcadores.
// Memoria del mapa: sobrevive a entrar y salir de la pestaña. No se guarda en
// localStorage: al recargar la página se pierde, igual que el resto de la vista.
const LOCATION_COLOR = '#3b7ddd';

interface Coordinates {
  latitude: number;
  longitude: number;
}

interface PlaceResult {
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  address?: { house_number?: string; road?: string };
}

const userLocationIcon = L.divIcon({
  className: 'user-location-icon',
  html: '<span aria-hidden="true"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const searchedPlaceIcon = L.divIcon({
  className: 'searched-place-icon',
  html: '<span aria-hidden="true"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

function zoomToKeepUserAndPlaceVisible(map: L.Map, user: Coordinates, place: L.LatLng) {
  const bounds = L.latLngBounds([user.latitude, user.longitude], place);
  return Math.min(16, Math.max(3, map.getBoundsZoom(bounds, false, L.point(48, 112)) - 1));
}

// Plantas cercanas (RF2): el radio efectivo por modo vive en services/nearby
// (aventura fijo, resto el deslizador); el número de plantas sale de una regla
// de tres (100 plantas por cada 1000 m) para no saturar el mapa.
// Refresco de plantas cercanas: si el usuario se ha movido menos que esto
// desde la última consulta, la lista anterior sigue siendo válida.
const NEARBY_REFRESH_METERS = 200;
// Círculo mínimo pintado al ir a un ejemplar suelto («Ver en el mapa»), para
// que el punto sea localizable a simple vista.
const POI_CACHE_TTL_MS = 5 * 60 * 1000;
// Radio propuesto para considerar que se ha llegado al inicio de la ruta.
const ARRIVAL_RADIUS_M = 50;
// Tiempo que permanece visible el seguimiento tras completar la última parada.
const COMPLETED_DISMISS_MS = 10_000;

const poiAreaCache = new Map<string, { savedAt: number; items: Array<{id: number; name: string; lat: number; lon: number; distance: number}> }>();

function poiCacheKey(center: Coordinates, radius: number): string {
  return `${center.latitude.toFixed(5)}:${center.longitude.toFixed(5)}:${radius}`;
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function normalizeLocationName(value: string): string {
  return repairTextEncoding(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();
}

/** Junta ejemplares con coordenadas prácticamente iguales en un único pin. */
function groupSelectedLocations(pins: PlantPin[]): PlantPin[] {
  const cells = new Map<string, PlantPin[]>();
  for (const pin of pins) {
    // Una celda de 0,0001° equivale aproximadamente a 8–11 metros en València.
    const key = `${Math.round(pin.latitude * 10_000)}:${Math.round(pin.longitude * 10_000)}`;
    const cell = cells.get(key);
    if (cell) cell.push(pin);
    else cells.set(key, [pin]);
  }
  return [...cells.values()].map((cell) => {
    if (cell.length === 1) return cell[0];
    return {
      ...cell[0],
      latitude: cell.reduce((total, pin) => total + pin.latitude, 0) / cell.length,
      longitude: cell.reduce((total, pin) => total + pin.longitude, 0) / cell.length,
      count: cell.length,
    };
  });
}

/** Marcadores canvas para lotes grandes de ubicaciones de una ficha. */
function addSpeciesLocationMarkers(map: L.Map, pins: PlantPin[], onOpen?: (pin: PlantPin) => void): L.LayerGroup {
  const layer = L.layerGroup();
  const renderer = L.canvas({ padding: 0.5 });
  const selection = getComputedStyle(document.documentElement).getPropertyValue('--color-selection').trim();
  const surface = getComputedStyle(document.documentElement).getPropertyValue('--color-surface').trim();
  for (const pin of pins) {
    const marker = L.circleMarker([pin.latitude, pin.longitude], {
      renderer,
      radius: pin.count && pin.count > 1 ? Math.min(12, 7 + Math.log2(pin.count)) : 6,
      weight: 2,
      color: surface,
      fillColor: selection,
      fillOpacity: 0.9,
    });
    if (pin.count && pin.count > 1) {
      marker.bindTooltip(String(pin.count), {
        permanent: true,
        direction: 'center',
        className: 'selected-species-count',
      });
    } else {
      marker.bindTooltip(pin.displayName, { direction: 'top', offset: L.point(0, -8) });
    }
    if (onOpen) marker.on('click', () => onOpen(pin));
    marker.addTo(layer);
  }
  return layer.addTo(map);
}

/** Progreso rastreable en el mapa: la sesión activa (incluso en sus 15 s finales) o una ruta en curso. */
function loadTrackingProgress(routeId: number): RouteProgress | null {
  const active = loadActiveRouteProgress();
  if (active && active.routeId === routeId) return active;
  const saved = loadRouteProgress(routeId);
  return saved && !saved.completed ? saved : null;
}

export interface MapPageProps {
  /** Abre la ficha de la planta tocada (F03.1). App la pinta como overlay para
   * que el mapa siga montado y conserve centro y zoom al volver (PA 691). */
  onOpenPlant?: (plant: PlantPin) => boolean;
}

/**
 * Mapa interactivo de Valencia: capa base de OpenStreetMap, ubicación del
 * usuario y búsqueda de lugares (Nominatim). El mapa base anterior
 * (`MapView`) sigue disponible para incrustar capas de especies.
 */
export function MapPage({ onOpenPlant }: MapPageProps = {}) {
  const { t, lang, mode } = useApp();
  const { isFavorite, toggleFavorite, recordHistory } = useSavedItems();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [canGoBack] = useState(() => location.key !== 'default'
    && ((location.state as { back?: boolean } | null)?.back === true
      || ['verRuta', 'zona', 'verEspecie', 'barrio'].some((key) => searchParams.has(key))));
  // Ruta pintada: el parámetro `verRuta` manda al iniciarla; si ya no está
  // (el usuario cambió de pestaña), se recupera la última pintada. Solo se
  // borra con «Limpiar mapa» o al iniciar otra.
  const verRutaRaw = searchParams.get('verRuta');
  const paramRouteId = verRutaRaw !== null && /^\d+$/.test(verRutaRaw) ? Number(verRutaRaw) : null;
  const [savedRouteId, setSavedRouteId] = useState<number | null>(() => {
    const painted = getPaintedRoute();
    if (painted !== null) return painted;
    const approaching = loadApproachingRouteId();
    if (approaching !== null) return approaching;
    const active = loadActiveRouteProgress();
    return active && !active.completed ? active.routeId : null;
  });
  const routeId = paramRouteId ?? savedRouteId;
  const routeVisible = routeId !== null;
  const [approachingRouteId, setApproachingStateId] = useState<number | null>(() => loadApproachingRouteId());
  const accessActive = searchParams.has('irAlInicio') || (routeId !== null && approachingRouteId === routeId);
  const [accessInfo, setAccessInfo] = useState<RouteAccess | null>(null);
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [activeRoute, setActiveRoute] = useState<RouteProgress | null>(() => {
    const painted = getPaintedRoute();
    const approaching = loadApproachingRouteId();
    const active = loadActiveRouteProgress();
    const initialId = paramRouteId ?? painted ?? approaching ?? (active && !active.completed ? active.routeId : null);
    return initialId !== null ? loadTrackingProgress(initialId) : null;
  });
  const [completedBanner, setCompletedBanner] = useState<{ routeId: number; progress: RouteProgress } | null>(null);
  const [loadedRoute, setLoadedRoute] = useState<RouteDetail | null>(null);
  const [routeLoadError, setRouteLoadError] = useState<string | null>(null);
  const [gpsSignalLost, setGpsSignalLost] = useState(false);
  const searchParamsRef = useRef(searchParams);
  useEffect(() => {
    searchParamsRef.current = searchParams;
  }, [searchParams]);
  const navigate = useNavigate();
  // Zonas verdes (NM-08, PA 3011): capa apagada por defecto para no cargar el
  // mapa; `?zona=<grupo>` la enciende, resalta ese parque y lo encuadra.
  const zoneParam = searchParams.get('zona');
  const selectedZone = zoneParam !== null && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(zoneParam) ? zoneParam : null;
  const [greenAreasToggled, setGreenAreasToggled] = useState(mode === 'aventura');
  const [, setDiscoveredZones] = useState<string[]>(() => mode === 'aventura' ? readDiscoveredZones() : []);
  // Con el filtro de especie de un parque activo, «Ocultar parques» solo quita
  // el contorno: `?zona=` se queda en la URL porque hace falta para pedir los
  // ejemplares, y por eso la capa se apaga con este estado y no con la URL.
  const [zoneLayerHidden, setZoneLayerHidden] = useState(false);
  // Sube cada vez que la capa queda pintada: avisa al efecto que resalta el parque.
  const [greenAreasVersion, setGreenAreasVersion] = useState(0);
  const [greenAreasFailed, setGreenAreasFailed] = useState(false);
  const greenAreasLayerRef = useRef<GreenAreasLayer | null>(null);
  // Zonas verdes cargadas: la capa del interruptor las dibuja, y el mapa las
  // usa además para agrupar por parque los pines de plantas (NM-08).
  const [greenAreas, setGreenAreas] = useState<GreenArea[] | null>(null);
  // Parque que estaba resaltado al apagar la capa: al volver a encenderla se
  // vuelve a resaltar en lugar de quedarse sin contorno.
  const [rememberedZone, setRememberedZone] = useState<string | null>(null);
  // Parques cuya tarjeta de descarga el usuario ha cerrado, y aviso de «descargado».
  const [dismissedDownloads, setDismissedDownloads] = useState<string[]>([]);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const closeSavedToast = useCallback(() => setSavedToast(null), []);
  // Zona resaltada (`?zona=`): su caja reúne todos los polígonos del parque y
  // permite descargarla para usarla sin conexión desde el propio mapa.
  const selectedZoneBox = useMemo(() => {
    const parts = selectedZone ? (greenAreas ?? []).filter((area) => area.groupSlug === selectedZone) : [];
    if (parts.length === 0) return null;
    return {
      bbox: [
        Math.min(...parts.map((area) => area.bbox[0])), Math.min(...parts.map((area) => area.bbox[1])),
        Math.max(...parts.map((area) => area.bbox[2])), Math.max(...parts.map((area) => area.bbox[3])),
      ] as [number, number, number, number],
      plants: parts.reduce((total, area) => total + (area.plants ?? 0), 0),
    };
  }, [selectedZone, greenAreas]);
  const parksLayerRef = useRef<L.LayerGroup | null>(null);
  // Por debajo del zoom de parque, las plantas de una zona verde se agrupan en
  // un solo marcador: en Viveros o el Turia son cientos y tapan el mapa.
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const searchAreaCircleRef = useRef<L.Circle | null>(null);
  const searchedPlaceMarkerRef = useRef<L.Marker | null>(null);
  const plantsLayerRef = useRef<L.LayerGroup | null>(null);
  const cancelPlantFramesRef = useRef<(() => void) | null>(null);
  const selectedSpeciesLayerRef = useRef<L.LayerGroup | null>(null);
  const poisLayerRef = useRef<L.LayerGroup | null>(null);
  const sponsorsLayerRef = useRef<L.LayerGroup | null>(null);
  const locatedItemRef = useRef<L.Circle | null>(null);
  const groupAreaRef = useRef<L.Circle | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const accessLayerRef = useRef<L.LayerGroup | null>(null);
  const autoStartedRouteRef = useRef<number | null>(null);
  const routeAbortRef = useRef<AbortController | null>(null);
  // Repintado de la capa de plantas: lo llama Leaflet en `moveend` sin pasar
  // por React (un setState aquí rerenderiza el panel y vuelve a agrupar 67k
  // plantas en cada movimiento).
  const repaintPlantsRef = useRef<() => void>(() => undefined);
  const repaintPoisRef = useRef<() => void>(() => undefined);
  const repaintSponsorsRef = useRef<() => void>(() => undefined);
  const paintedCenterRef = useRef<Coordinates | null>(null);
  const groupAreasRef = useRef<Map<number, GroupArea>>(new Map());
  // Área de cada grupo indexada por cualquier miembro (para «Ver en el mapa»).
  const memberAreasRef = useRef<Map<number, GroupArea>>(new Map());
  const currentPositionRef = useRef<Coordinates | null>(null);
  // Centrar al entrar es puntual: se omite si la URL trae `verRuta` (la ruta
  // manda), `verEspecie` (manda el ejemplar) o `zona` (manda el parque).
  // El navbar y «Ver el mapa» del inicio piden el centrado con centerRequest,
  // aunque MapPage siga montado o haya una ruta guardada.
  const followUserRef = useRef(paramRouteId === null && !searchParams.has('verEspecie') && selectedZone === null);
  const keepBothVisibleRef = useRef(false);
  // `onOpenPlant` llega por props y cambia de identidad: se lee por ref para no
  // redibujar las capas (y la ruta) en cada render de App.
  const onOpenPlantRef = useRef(onOpenPlant);
  useEffect(() => {
    onOpenPlantRef.current = onOpenPlant;
  }, [onOpenPlant]);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlaceResult[]>([]);
  const [searchError, setSearchError] = useState('');
  const [isSubmittingSearch, setIsSubmittingSearch] = useState(false);
  const [plantsFailed, setPlantsFailed] = useState(false);
  const [focusMessage, setFocusMessage] = useState('');
  const [focusLoading, setFocusLoading] = useState(false);
  const [selectedSpeciesName, setSelectedSpeciesName] = useState('');
  const [selectedSpeciesLocationCount, setSelectedSpeciesLocationCount] = useState(0);
  const [hiddenSpeciesId, setHiddenSpeciesId] = useState<number | null>(null);
  // «Ver en el mapa» desde la ficha de un parque (`?zona=&verEspecie=`): el mapa
  // enseña solo los ejemplares de esa especie dentro del parque, sin las plantas
  // cercanas al usuario, para que quede limpio aunque el usuario esté lejos.
  const speciesRaw = searchParams.get('verEspecie');
  const zoneSpeciesId = selectedZone !== null && speciesRaw !== null && /^\d+$/.test(speciesRaw) ? Number(speciesRaw) : null;
  const greenAreasOn = !(zoneLayerHidden && zoneSpeciesId !== null) && (greenAreasToggled || selectedZone !== null);
  useEffect(() => {
    if (zoneSpeciesId === null) setZoneLayerHidden(false);
  }, [zoneSpeciesId]);
  const [zoneSpecies, setZoneSpecies] = useState<{ name: string; pins: PlantPin[] } | null>(null);
  const [zoneSpeciesFailed, setZoneSpeciesFailed] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [mapControlsOpen, setMapControlsOpen] = useState(false);
  const [radiusOpen, setRadiusOpen] = useState(false);
  const [previewPlant, setPreviewPlant] = useState<{
    pin: PlantPin;
    commonName: string;
    scientificName: string | null;
    family: string | null;
    photoUrl: string | null;
    summary: string | null;
  } | null>(null);
  const [previewAnchor, setPreviewAnchor] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    placement: 'up' | 'down';
    arrowLeft: number;
  } | null>(null);
  const previewCardRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!previewPlant) {
      setPreviewAnchor(null);
      return;
    }
    const map = mapRef.current;
    if (!map || typeof map.getSize !== 'function' || typeof map.latLngToContainerPoint !== 'function') {
      setPreviewAnchor(null);
      return;
    }
    const CARD_W = 236;
    const PAD = 12;
    const TOP_SAFE = 84;
    const BOTTOM_SAFE = 100;
    const PIN_GAP = 24;

    const update = () => {
      const size = map.getSize();
      if (!size || size.x <= 0 || size.y <= 0) {
        setPreviewAnchor(null);
        return;
      }
      const point = map.latLngToContainerPoint([previewPlant.pin.latitude, previewPlant.pin.longitude]);
      const cardH = previewCardRef.current?.offsetHeight || 300;
      const spaceAbove = point.y - TOP_SAFE - PIN_GAP;
      const spaceBelow = size.y - BOTTOM_SAFE - point.y - PIN_GAP;
      const placement: 'up' | 'down' = spaceAbove >= cardH || spaceAbove >= spaceBelow ? 'up' : 'down';
      const maxLeft = Math.max(PAD, size.x - CARD_W - PAD);
      const left = Math.min(Math.max(PAD, point.x - CARD_W / 2), maxLeft);
      const arrowLeft = Math.min(Math.max(24, point.x - left), CARD_W - 24);

      if (placement === 'up') {
        const rawBottom = size.y - (point.y - PIN_GAP);
        const maxBottom = Math.max(PAD, size.y - TOP_SAFE - cardH);
        const bottom = Math.min(Math.max(PAD, rawBottom), maxBottom);
        setPreviewAnchor({ left, bottom, placement, arrowLeft });
      } else {
        const rawTop = point.y + PIN_GAP;
        const maxTop = Math.max(TOP_SAFE, size.y - BOTTOM_SAFE - cardH);
        const top = Math.min(Math.max(TOP_SAFE, rawTop), maxTop);
        setPreviewAnchor({ left, top, placement, arrowLeft });
      }
    };

    update();
    map.on('move', update);
    map.on('zoom', update);
    map.on('resize', update);
    return () => {
      map.off('move', update);
      map.off('zoom', update);
      map.off('resize', update);
    };
  }, [previewPlant]);

  const openPlantPreview = useCallback((pin: PlantPin): boolean => {
    setExploreOpen(false);
    setMapControlsOpen(false);
    setRadiusOpen(false);
    const initialCommon = repairTextEncoding(pin.displayName || pin.scientificName || '');
    const initialScientific = pin.scientificName ? repairTextEncoding(pin.scientificName) : null;
    setPreviewPlant({
      pin,
      commonName: initialCommon,
      scientificName: initialScientific,
      family: null,
      photoUrl: null,
      summary: null,
    });
    void getSpeciesList(lang)
      .then((items) => {
        const matched = pin.speciesId != null
          ? items.find((entry) => entry.id === pin.speciesId)
          : (() => {
              const idx = findSpeciesIndexByScientificName(items, pin.scientificName ?? null);
              return idx !== null ? items[idx] : undefined;
            })();
        if (!matched) return;
        const resolvedCommon = commonNameFor(matched.names, lang) ?? matched.scientificName;
        setPreviewPlant((current) =>
          current && current.pin.id === pin.id
            ? {
                ...current,
                pin: current.pin.speciesId == null ? { ...current.pin, speciesId: matched.id } : current.pin,
                commonName: repairTextEncoding(resolvedCommon),
                scientificName: repairTextEncoding(matched.scientificName),
                family: matched.profile?.family ? repairTextEncoding(matched.profile.family) : null,
                photoUrl: matched.image?.url ?? null,
                summary: matched.content ? repairTextEncoding(matched.content) : null,
              }
            : current,
        );
      })
      .catch(() => undefined);
    return true;
  }, [lang]);
  const [exploreTab, setExploreTab] = useState<'near' | 'zone'>('near');
  const [pois, setPois] = useState<Array<{id: number; name: string; lat: number; lon: number; distance: number}>>([]);
  const [sponsors, setSponsors] = useState<Array<{id: number; businessName: string; sponsorLocation: string; latitude: number; longitude: number}>>([]);
  const [areaLoading, setAreaLoading] = useState(false);
  const [poiLoading, setPoiLoading] = useState(false);
  const [areaFailed, setAreaFailed] = useState(false);
  // «En la zona» alimenta solo su lista: estados propios para no tocar ni las
  // plantas ni los POIs que se pintan en el mapa.
  const [zonePlants, setZonePlants] = useState<PlantPin[] | null>(null);
  const [zonePois, setZonePois] = useState<Array<{id: number; name: string; lat: number; lon: number; distance: number}>>([]);
  const [zoneLoading, setZoneLoading] = useState(false);
  const [zonePoiLoading, setZonePoiLoading] = useState(false);
  const [zoneFailed, setZoneFailed] = useState(false);
  const [poiFicha, setPoiFicha] = useState<{id?: number; name: string; distance: number; lat?: number; lon?: number} | null>(null);
  const openPoiFicha = useCallback((poi: {id?: number; name: string; distance: number; lat?: number; lon?: number}) => {
    setPoiFicha(poi);
    recordHistory({
      kind: 'place',
      itemKey: poiItemKey(poi.name, poi.id),
      title: poi.name,
      subtitle: t('saved.placeVisited'),
      latitude: poi.lat,
      longitude: poi.lon,
      interaction: 'visited',
    });
  }, [recordHistory, t]);
  const areaRequestRef = useRef<AbortController | null>(null);
  const zoneRequestRef = useRef<AbortController | null>(null);
  const lastNominatimSearchAt = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);

  // Plantas del mapa: sin posición conocida se pintan las globales (UT 908);
  // en cuanto hay posición, las cercanas al usuario con parámetros por modo.
  const [sliderRadius, setSliderRadius] = useState(readNearbyRadius);
  // Aventura fija 1 km; paseo usa el valor del deslizador de Ajustes.
  const radius = effectiveNearbyRadius(mode, sliderRadius);
  const [plants, setPlantsState] = useState<PlantPin[] | null>(null);
  // Áreas de los grupos calculados en el cargador (el render no vuelve a agrupar).
  const [groupAreas, setGroupAreas] = useState<{
    byId: Map<number, GroupArea>; byMember: Map<number, GroupArea>;
  }>({ byId: new Map(), byMember: new Map() });
  const [plantProgress, setPlantProgress] = useState<{ loaded: number, total: number } | null>(null);
  const [initialPlantsPending, setInitialPlantsPending] = useState(true);
  const [showPlantToast, setShowPlantToast] = useState(false);
  const [toastExiting, setToastExiting] = useState(false);
  const [toastKey, setToastKey] = useState(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastHideRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const plantsRef = useRef<PlantPin[] | null>(null);
  // Resultado de «Explorar cerca», separado de los pines del mapa: un área sin
  // ejemplares deja la lista vacía, pero el mapa conserva lo que ya mostraba.
  const [areaPlants, setAreaPlants] = useState<PlantPin[] | null>(null);
  const plantsAbortRef = useRef<AbortController | null>(null);
  const plantsLoadingRef = useRef(false);
  const lastRequestedCenterRef = useRef<Coordinates | null>(null);
  const speciesFocusRequestRef = useRef(0);
  const lastFetchCenterRef = useRef<Coordinates | null>(null);
  const {
    status: locationPermission,
    position: locatedPosition,
    allow: allowLocation,
    deny: denyLocation,
  } = useLocationPermission();

  const setPlants = useCallback((pins: PlantPin[] | null) => {
    plantsRef.current = pins;
    setPlantsState(pins);
  }, []);

  const loadArea = useCallback((center: Coordinates, searchRadius = radius, target: 'near' | 'zone' = 'near') => {
    // El mismo cálculo alimenta «Cercanos» o, bajo demanda, «En la zona».
    // Cada destino tiene su propio estado: la zona nunca sustituye a los datos
    // que se pintan en el mapa.
    const isZone = target === 'zone';
    const requestRef = isZone ? zoneRequestRef : areaRequestRef;
    const setPlantsForArea = isZone ? setZonePlants : setAreaPlants;
    const setPoisForArea = isZone ? setZonePois : setPois;
    const setLoading = isZone ? setZoneLoading : setAreaLoading;
    const setLoadingPois = isZone ? setZonePoiLoading : setPoiLoading;
    const setFailed = isZone ? setZoneFailed : setAreaFailed;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setFailed(false);
    fetchNearbyTrees({ latitude: center.latitude, longitude: center.longitude, radius: searchRadius, lang }, controller.signal)
      .then((response) => {
        const found = response.trees.map((plant) => ({
          id: plant.id, displayName: plant.displayName, scientificName: plant.scientificName ?? plant.reportedScientificName,
          latitude: plant.latitude, longitude: plant.longitude, identified: plant.speciesId !== null,
          speciesId: plant.speciesId, distance: plant.distance,
          greenAreaId: plant.greenAreaId ?? null,
        }));
        setPlantsForArea(found);
      })
      .catch(() => { if (!controller.signal.aborted) { setPlantsForArea([]); setFailed(true); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    const cachedPois = poiAreaCache.get(poiCacheKey(center, searchRadius));
    if (cachedPois && Date.now() - cachedPois.savedAt < POI_CACHE_TTL_MS) {
      setPoisForArea(cachedPois.items);
      setLoadingPois(false);
      return;
    }
    setLoadingPois(true);
    fetchNearbyPois(
      { latitude: center.latitude, longitude: center.longitude, radius: searchRadius, limit: 400, lang },
      controller.signal,
    )
      .then((list) => {
        if (controller.signal.aborted) return;
        const items = list.map((poi) => ({
          id: poi.id,
          name: repairTextEncoding(poi.name),
          lat: poi.latitude,
          lon: poi.longitude,
          distance: poi.distance,
        }));
        poiAreaCache.set(poiCacheKey(center, searchRadius), { savedAt: Date.now(), items });
        setPoisForArea(items);
        setLoadingPois(false);
      })
      .catch(() => { if (!controller.signal.aborted) { setPoisForArea([]); setLoadingPois(false); } });
  }, [lang, radius, setPlants]);

  useEffect(() => {
    if (locationPermission === null) return;
    const center = locatedPosition ?? VALENCIA;
    loadArea(center, locatedPosition ? radius : 10000);
  }, [locationPermission, locatedPosition, loadArea, radius]);

  // Radio efectivo de cercanas, vivo para updateUserLocation (memoizado sin
  // dependencias, como el cargador de abajo).
  const effectiveRadiusRef = useRef(radius);
  useEffect(() => {
    effectiveRadiusRef.current = radius;
  });

  // Cargador cercanas reasignado tras cada render para que updateUserLocation
  // (memoizado) use siempre el radio, idioma y modo vigentes.
  /** Abre (o reabre al tocar el círculo) la tarjeta de carga durante 3 s. */
  const openPlantToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (toastHideRef.current) clearTimeout(toastHideRef.current);
    setToastExiting(false);
    setShowPlantToast(true);
    setToastKey((key) => key + 1); // remonta el nodo para repetir la animación
    toastTimerRef.current = setTimeout(() => setToastExiting(true), 3000);
    toastHideRef.current = setTimeout(() => {
      setShowPlantToast(false);
      setToastExiting(false);
    }, 3500);
  }, []);

  const initialToastShownRef = useRef(false);
  useEffect(() => {
    if (initialToastShownRef.current) return;
    if (!initialPlantsPending || locationPermission === 'prompt') return;
    initialToastShownRef.current = true;
    openPlantToast();
  }, [initialPlantsPending, locationPermission, openPlantToast]);
  const drawUser = useCallback((coords: Coordinates) => {
    const map = mapRef.current;
    if (!map) return;
    const point: L.LatLngExpression = [coords.latitude, coords.longitude];
    if (userMarkerRef.current) userMarkerRef.current.setLatLng(point);
    else {
      userMarkerRef.current = L.marker(point, {
        icon: userLocationIcon, keyboard: false, interactive: false, zIndexOffset: 1000,
      }).addTo(map);
    }
    if (searchAreaCircleRef.current) {
      searchAreaCircleRef.current.setLatLng(point).setRadius(effectiveRadiusRef.current);
    } else {
      searchAreaCircleRef.current = L.circle(point, {
        radius: effectiveRadiusRef.current, color: LOCATION_COLOR, fillColor: LOCATION_COLOR,
        fillOpacity: 0.12, weight: 1, interactive: false,
      }).addTo(map);
    }
  }, []);

  const loadPlantsRef = useRef<(coords: Coordinates) => void>(() => undefined);
  useEffect(() => {
    // Esperamos a que se resuelva el permiso: mientras `status` es null no se
    // pinta nada. Con GPS se pide solo el radio efectivo (1 km en aventura,
    // el del deslizador en paseo) para no transferir el inventario completo;
    // sin GPS no hay círculo azul y se cargan todas las plantas.
    if (locationPermission === null) return;
    loadPlantsRef.current = (coords: Coordinates) => {
      const modeRadius = locatedPosition !== null ? radius : 10000;
      // Sin regla de 100 plantas por km: las plantas cercanas se agrupan por
      // especie, así que se piden todas las que entren en el radio.
      const last = lastFetchCenterRef.current;
      // Con la lista ya poblada basta con no repetir la consulta en cada paso;
      // si está vacía (fuera de cobertura) se vuelve a intentar al moverse.
      const loaded = plantsRef.current !== null && plantsRef.current.length > 0;
      lastRequestedCenterRef.current = coords;
      if (last && (loaded || plantsLoadingRef.current) && metersBetween(last, coords) < NEARBY_REFRESH_METERS) return;
      // Si ya se está cargando, NO la abortamos: 67k plantas se pidieron para
      // una posición y deben terminar. La siguiente posición se atenderá al
      // terminar, en lugar de reiniciar la descarga una y otra vez.
      if (plantsLoadingRef.current) return;
      plantsLoadingRef.current = true;
      const controller = new AbortController();
      plantsAbortRef.current = controller;
      lastFetchCenterRef.current = coords;
      // La rueda aparece ya en el primer render útil, con el anillo vacío.
      setPlantProgress({ loaded: 0, total: 0 });
      openPlantToast();
      const loadPages = async () => {
        let offset = 0;
        let total = 0;
        let more = true;
        let fromCache = false;
        const found: PlantPin[] = [];
        const groupedAreas = new Map<number, GroupArea>();
        const memberAreas = new Map<number, GroupArea>();
        const allTrees: Array<Parameters<typeof saveNearbyTreesCache>[1][number]> = [];
        do {
          const response = await fetchNearbyTrees(
            { latitude: coords.latitude, longitude: coords.longitude, radius: modeRadius,
              limit: NEARBY_PAGE_SIZE, offset, lang },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          total = response.total;
          fromCache = response.cached === true;
          allTrees.push(...response.trees);
          const pagePins: PlantPin[] = response.trees.map((plant) => ({
            id: plant.id,
            displayName: plant.displayName,
            scientificName: plant.scientificName ?? plant.reportedScientificName,
            latitude: plant.latitude,
            longitude: plant.longitude,
            identified: plant.speciesId !== null,
            speciesId: plant.speciesId,
            distance: plant.distance,
            greenAreaId: plant.greenAreaId ?? null,
          }));
          // Agrupar en el worker (o directamente si no está disponible) evita
          // que el hilo principal procese los 20k de cada página.
          let grouped: GroupedPlants;
          try {
            grouped = await groupOffThread(pagePins);
          } catch {
            grouped = groupNearbyPlants(pagePins);
          }
          found.push(...grouped.pins);
          for (const [id, area] of grouped.areasById) groupedAreas.set(id, area);
          for (const [id, area] of grouped.areaByMemberId) memberAreas.set(id, area);
          offset += response.trees.length;
          more = response.trees.length > 0 && offset < total && total > 0;
          setPlantProgress({ loaded: found.length, total });
          // Publicación progresiva: cada página entra en cuanto llega, para no
          // agrupar y pintar las 67k de golpe al final. El filtro por radio y
          // por zonas hace que cada render trabaje con muchas menos plantas.
          if (found.length > 0) {
            setPlants([...found]);
            setGroupAreas({ byId: new Map(groupedAreas), byMember: new Map(memberAreas) });
          }
          // Desde caché no hay latencia de red: espaciar las páginas reparte
          // los re-renders y evita el tirón al publicar las 67k seguidas.
          if (response.cached && more) {
            await new Promise((resolve) => setTimeout(resolve, 120));
          }
        } while (more);
        if (!controller.signal.aborted && allTrees.length > 0) {
          // Guardar solo la carga completa: así la próxima entrada al mapa
          // sirve de IndexedDB y no vuelve a consultar Neon.
          void saveNearbyTreesCache(
            { latitude: coords.latitude, longitude: coords.longitude, radius: modeRadius, lang },
            allTrees,
          );
        }
        if (fromCache) {
          // La caché llega de golpe: dejar girar la rueda un instante para que
          // se vea que las plantas se están cargando también en este caso.
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      };
      loadPages().catch(() => {
        // Con plantas ya en pantalla, un fallo parcial no debe borrar la vista
        // ni mostrar un error: se conserva lo que ya se había cargado.
        if (!controller.signal.aborted && plantsRef.current === null) setPlantsFailed(true);
      }).finally(() => {
        // Solo la carga vigente decide: una abortada que termina tarde no toca
        // el estado de la que tomó el relevo.
        if (plantsAbortRef.current !== controller) return;
        plantsLoadingRef.current = false;
        if (controller.signal.aborted) {
          // Nos abortaron para cargar otra zona: esa nueva carga ya está en
          // marcha y maneja su propia rueda. No apagar el progreso aquí.
          return;
        }
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        if (toastHideRef.current) clearTimeout(toastHideRef.current);
        setInitialPlantsPending(false);
        setPlantProgress(null);
        setShowPlantToast(false);
        setToastExiting(false);
        // El GPS pidió otra zona mientras cargábamos: se atiende ahora, sin
        // haber abortado la descarga que ya estaba en marcha.
        const pending = lastRequestedCenterRef.current;
        if (pending && metersBetween(pending, coords) >= NEARBY_REFRESH_METERS) {
          lastFetchCenterRef.current = null;
          loadPlantsRef.current(pending);
        }
      });
    };
  });

  const updateUserLocation = useCallback((position: GeolocationPosition) => {
    const coords = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
    currentPositionRef.current = coords;
    setUserCoords(coords);
    setGpsSignalLost(false);
    const point: L.LatLngExpression = [coords.latitude, coords.longitude];
    const map = mapRef.current;

    if (!map) return;
    drawUser(coords);

    if (followUserRef.current) {
      // Centrar es puntual: al entrar al mapa o al pulsar el botón. Se consume
      // aquí para que las siguientes posiciones del GPS no arranquen el mapa
      // (una ruta cargada o una ficha abierta deben conservar su encuadre).
      followUserRef.current = false;
      map.setView(point, Math.max(map.getZoom(), 16), { animate: true });
    } else if (
      keepBothVisibleRef.current &&
      searchedPlaceMarkerRef.current &&
      !map.getBounds().contains(point)
    ) {
      const place = searchedPlaceMarkerRef.current.getLatLng();
      map.setView(
        place,
        Math.min(map.getZoom(), zoomToKeepUserAndPlaceVisible(map, coords, place)),
        { animate: true },
      );
    }

    // La carga la inicia el effects del permiso con esta misma posición.
  }, [drawUser]);

  useEffect(() => {
    if (!mapElementRef.current) return;

    const map = L.map(mapElementRef.current, {
      center: [VALENCIA.latitude, VALENCIA.longitude],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    });
    mapRef.current = map;
    addOfflineTileLayer(map);
    // TabLayout overlays the bottom bar and keeps the map at the full frame
    // height. Recalculate Leaflet's viewport after that absolute layout settles.
    const container = mapElementRef.current;
    const resizeObserver = container && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => map.invalidateSize({ pan: false, animate: false }))
      : null;
    if (container && resizeObserver) resizeObserver.observe(container);
    const resizeFrame = requestAnimationFrame(() => map.invalidateSize({ pan: false, animate: false }));
    map.on('dragstart', () => {
      followUserRef.current = false;
      keepBothVisibleRef.current = false;
      setExploreOpen(false);
    });
    map.on('click', () => {
      setExploreOpen(false);
    });

    return () => {
      cancelAnimationFrame(resizeFrame);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      userMarkerRef.current = null;
      searchAreaCircleRef.current = null;
      searchedPlaceMarkerRef.current = null;
      plantsLayerRef.current = null;
      selectedSpeciesLayerRef.current = null;
      parksLayerRef.current = null;
      groupAreaRef.current = null;
    };
  }, []);

  // Con posición conocida (la fija el permiso) la vía cercanas toma el relevo,
  // salvo que alrededor no haya ningún ejemplar: entonces se pintan las
  // globales para que el mapa no quede vacío fuera de València.

  // Plantas del inventario: sin posición conocida, las globales de la UT 908;
  // en cuanto hay posición, la vía cercanas toma el relevo con parámetros por
  // modo (aventura: radio fijo; resto: radio de Ajustes).
  useEffect(() => {
    if (locationPermission === null) return;
    // Permiso y posición llegan por separado: esperar a la posición para pedir
    // una sola vez con el radio definitivo. Pedir antes con 10 km y repetir
    // después con el radio del círculo duplicaba la transferencia.
    if (locationPermission === 'granted' && locatedPosition === null) return;
    if (plantsLoadingRef.current || plantsRef.current !== null) return;
    const current = locatedPosition ?? currentPositionRef.current ?? VALENCIA;
    loadPlantsRef.current({ latitude: current.latitude, longitude: current.longitude });
  }, [locationPermission, locatedPosition, radius]);

  // El círculo azul y el punto de ubicación solo salen con GPS.
  useEffect(() => {
    if (locatedPosition === null) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      searchAreaCircleRef.current?.remove();
      searchAreaCircleRef.current = null;
      return;
    }
    drawUser(locatedPosition);
  }, [locatedPosition, drawUser]);

  // Etiquetas de plantas junto al icono solo a partir del zoom de la UT 908.
  useEffect(() => {
    const map = mapRef.current;
    const container = mapElementRef.current;
    if (!map || !container) return;
    const syncLabels = () => {
      const zoom = map.getZoom();
      container.classList.toggle('plants-labels-visible', zoom >= 16);
      // Cuanto más lejos, más pequeños: parques y plantas dejan de solaparse.
      container.classList.toggle('plants-compact', zoom < 16);
      container.classList.toggle('plants-tiny', zoom <= 13);
    };
    syncLabels();
    map.on('zoomend', syncLabels);
    return () => {
      map.off('zoomend', syncLabels);
    };
  }, []);

  useEffect(() => {
    if (locationPermission !== 'granted') {
      setGpsSignalLost(false);
      return;
    }
    if (!navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      updateUserLocation,
      () => {
        // Pérdida de señal GPS: avisamos durante el seguimiento sin perder el progreso.
        setGpsSignalLost(true);
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [updateUserLocation, locationPermission]);


  // El navbar y «Ver en el mapa» piden el mismo centrado que al entrar: como
  // MapPage puede seguir montado (solo cambia la query), el ref no basta.
  const centerRequest = (location.state as { centerOnUser?: number } | null)?.centerOnUser;
  useEffect(() => {
    if (centerRequest === undefined) return;
    followUserRef.current = true;
    const current = currentPositionRef.current;
    const map = mapRef.current;
    if (current && map) {
      followUserRef.current = false;
      map.setView([current.latitude, current.longitude], Math.max(map.getZoom(), 16), { animate: true });
    }
  }, [centerRequest]);

  // Zonas verdes: se piden una vez por sesión (quedan en caché) aunque la capa
  // esté apagada, porque el mapa las necesita para agrupar las plantas por
  // parque. Si fallan, no se agrupa y no se avisa: el mapa sigue igual.
  useEffect(() => {
    let cancelled = false;
    fetchGreenAreas()
      .then((areas) => {
        if (!cancelled) setGreenAreas(areas);
      })
      .catch(() => {
        // Sin zonas no hay agrupación; el interruptor sí avisa si falla.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Capa de zonas verdes: se descarga la primera vez que se enciende (queda
  // en caché para la sesión) y se retira entera al apagarla.
  const openZoneLabel = t('map.greenAreaOpen');
  useEffect(() => {
    const map = mapRef.current;
    if (!greenAreasOn || !map) return;
    let cancelled = false;
    fetchGreenAreas()
      .then((areas) => {
        if (cancelled || mapRef.current !== map) return;
        greenAreasLayerRef.current = addGreenAreasLayer(map, areas, {
          onOpen: (groupSlug) => navigate(`/zona/${groupSlug}`),
          text: { open: openZoneLabel },
          discovered: mode === 'aventura' ? readDiscoveredZones() : undefined,
        });
        setGreenAreasVersion((current) => current + 1);
      })
      .catch(() => {
        if (!cancelled) setGreenAreasFailed(true);
      });
    return () => {
      cancelled = true;
      greenAreasLayerRef.current?.remove();
      greenAreasLayerRef.current = null;
    };
  }, [greenAreasOn, navigate, openZoneLabel, mode]);

  useEffect(() => {
    if (mode !== 'aventura') return;
    return subscribeDiscoveredZones(() => {
      const zones = readDiscoveredZones();
      setDiscoveredZones(zones);
      greenAreasLayerRef.current?.setDiscovered(zones);
    });
  }, [mode]);

  // Parque seleccionado: se resalta solo ese y el mapa se centra en él. Deja
  // de seguir al usuario para que la siguiente posición no deshaga el encuadre.
  useEffect(() => {
    const layer = greenAreasLayerRef.current;
    if (!layer) return;
    layer.select(selectedZone);
    if (selectedZone !== null && layer.fit(selectedZone)) {
      followUserRef.current = false;
      keepBothVisibleRef.current = false;
    }
  }, [greenAreasVersion, selectedZone]);

  const toggleGreenAreas = () => {
    if (zoneSpeciesId !== null) {
      // Con una especie del parque a la vista, ocultar o mostrar la capa no
      // toca ni la URL ni el filtro, y por tanto tampoco el encuadre del mapa.
      setGreenAreasFailed(false);
      if (greenAreasOn) {
        setZoneLayerHidden(true);
        setGreenAreasToggled(false);
      } else {
        setZoneLayerHidden(false);
        setGreenAreasToggled(true);
      }
      return;
    }
    if (greenAreasOn && selectedZone !== null) {
      // Al apagar la capa se quita el resaltado, pero se recuerda el parque.
      setRememberedZone(selectedZone);
      const params = new URLSearchParams(searchParams);
      params.delete('zona');
      setSearchParams(params, { replace: true });
    } else if (!greenAreasOn && rememberedZone !== null) {
      // Al encenderla de nuevo, vuelve el contorno del parque que había elegido.
      const params = new URLSearchParams(searchParams);
      params.set('zona', rememberedZone);
      setSearchParams(params, { replace: true });
    }
    setGreenAreasFailed(false);
    setGreenAreasToggled(!greenAreasOn);
  };

  // Área de un grupo de plantas (RF2): círculo que cubre a sus miembros, fuera
  // de React porque es estado puro de Leaflet. Se limpia al reconstruir la capa.
  const clearGroupArea = useCallback(() => {
    groupAreaRef.current?.remove();
    groupAreaRef.current = null;
  }, []);

  /** Pinta el área de un grupo sin tocar la vista: al tocar un marcador se
   * abre su ficha y el mapa debe conservar centro y zoom (PA 691). */
  const drawArea = useCallback((center: Coordinates, radius: number) => {
    const map = mapRef.current;
    if (!map) return;
    clearGroupArea();
    groupAreaRef.current = L.circle([center.latitude, center.longitude], {
      radius,
      className: 'plant-group-area',
      interactive: false,
    }).addTo(map);
  }, [clearGroupArea]);

  // Repintado al desplazarse: Leaflet mueve los marcadores por sí solo, pero
  // el muestreo depende del viewport, así que al soltar hay que recalcular.
  // Con retardo y umbral para no reconstruir cientos de iconos en cada paso.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const repaint = (force = false) => {
      const center = map.getCenter();
      const point = { latitude: center.lat, longitude: center.lng };
      const last = paintedCenterRef.current;
      if (!force && last && metersBetween(last, point) < 300) return;
      paintedCenterRef.current = point;
      repaintPlantsRef.current();
      repaintPoisRef.current();
      repaintSponsorsRef.current();
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; repaint(); }, 250);
    };
    const onZoom = () => { if (timer) { clearTimeout(timer); timer = null; } repaint(true); };
    map.on('moveend', schedule);
    map.on('zoomend', onZoom);
    return () => {
      if (timer) clearTimeout(timer);
      map.off('moveend', schedule);
      map.off('zoomend', onZoom);
    };
  }, []);

  // Agrupación fina: se calcula UNA VEZ cuando cambian las plantas (o la capa
  // de parques), no en cada zoom. Con 67k plantas cuesta ~0,4 s; repetirlo en
  // cada moveend era lo que congelaba el mapa.
  const plantGroups = useMemo(() => {
    let source = zoneSpeciesId !== null ? (zoneSpecies?.pins ?? []) : plants;
    if (!source) return null;
    // Con GPS solo se pintan los ejemplares dentro del círculo azul.
    if (locatedPosition !== null && zoneSpeciesId === null) {
      source = source.filter((pin) => metersBetween(locatedPosition, pin) <= radius);
    }
    // Con la capa de zonas encendida, el parque absorbe a sus plantas: se
    // ocultan del mapa y solo se ve su marcador con el recuento.
    if (greenAreasOn && zoneSpeciesId === null) {
      const zoneIds = new Set((greenAreas ?? []).map((area) => area.id));
      source = source.filter((pin) => pin.greenAreaId == null || !zoneIds.has(pin.greenAreaId));
    }
    const parks = zoneSpeciesId === null && greenAreas !== null
      ? clusterPlantsByPark(source, greenAreas)
      : null;
    // Grupos finos de cada zona para poder soltarlos poco a poco al acercarse.
    const parkGroups = new Map<string, PlantPin[]>();
    for (const [slug, members] of parks?.membersByGroup ?? []) {
      parkGroups.set(slug, groupNearbyPlants(members).pins
        .sort((a, b) => (b.count ?? 1) - (a.count ?? 1)));
    }
    return {
      parks: parks?.clusters ?? [],
      membersByGroup: parks?.membersByGroup ?? new Map<string, PlantPin[]>(),
      parkGroups,
      loose: parks ? parks.loose : source,
      // `plants` ya llega agrupado del cargador: solo se filtra aquí.
      groups: {
        pins: parks ? parks.loose : source,
        areasById: groupAreas.byId,
        areaByMemberId: groupAreas.byMember,
      },
    };
  }, [plants, zoneSpecies, zoneSpeciesId, greenAreas, greenAreasOn, locatedPosition, radius, groupAreas]);

  // Capa de marcadores de plantas: en cada movimiento solo se filtran al viewport
  // los grupos ya calculados y se cogen los más numerosos (muestreo barato).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const paint = () => {
    if (plantsLayerRef.current) {
      plantsLayerRef.current.remove();
      plantsLayerRef.current = null;
    }
    parksLayerRef.current?.remove();
    parksLayerRef.current = null;
    clearGroupArea();
    const bounds = map.getBounds();
    const zoom = map.getZoom();
    // Cuanto más lejos, más ejemplares absorbe la zona: contador grande y
    // menos iconos. Al acercarse se van soltando grupos de la zona al mapa.
    const absorbedFraction = zoom <= 15 ? 1 : zoom === 16 ? 0.5 : zoom === 17 ? 0.25 : 0;
    const parkMarkers = [];
    const releasedFromParks: PlantPin[] = [];
    for (const cluster of plantGroups?.parks ?? []) {
      if (!bounds.contains([cluster.latitude, cluster.longitude])) continue;
      const groups = plantGroups?.parkGroups.get(cluster.groupSlug) ?? [];
      const absorbed = groups.slice(0, Math.round(groups.length * absorbedFraction));
      releasedFromParks.push(...groups.slice(absorbed.length));
      const shown = absorbed.reduce((sum, group) => sum + (group.count ?? 1), 0);
      if (shown > 0) parkMarkers.push({ ...cluster, shown });
    }
    if (parkMarkers.length > 0) {
      parksLayerRef.current = addParkMarkers(
        map,
        parkMarkers,
        (groupSlug) => {
          setExploreOpen(false);
          navigate(`/zona/${groupSlug}`);
        },
        { label: (cluster) => t('map.parkPlants', { name: cluster.name, count: cluster.total ?? cluster.shown }) },
      );
    }
    if (!plantGroups || (plantGroups.loose.length === 0 && releasedFromParks.length === 0)) {
      groupAreasRef.current = new Map();
      memberAreasRef.current = new Map();
      return;
    }
    const popupFor = (pin: PlantPin) => {
      if (pin.distance === undefined) return undefined;
      const detail = pin.count !== undefined && pin.count > 1
        ? `${escapeHtml(t('map.plantGroup', { n: pin.count }))} · `
        : '';
      return `<strong>${escapeHtml(pin.displayName)}</strong><br>${detail}${escapeHtml(formatDistance(pin.distance, lang))}`;
    };
    const visible = [...plantGroups.groups.pins, ...releasedFromParks]
      .filter((pin) => bounds.contains([pin.latitude, pin.longitude]));
    let pins = visible;
    if (visible.length > 12) {
      // Rejilla adaptativa al zoom para evitar sobrecarga visual: agrupa por
      // celda de pantalla y suma el recuento total de ejemplares de cada celda.
      const cols = zoom <= 14 ? 4 : zoom === 15 ? 5 : zoom === 16 ? 6 : zoom === 17 ? 8 : 10;
      const rows = zoom <= 14 ? 6 : zoom === 15 ? 7 : zoom === 16 ? 8 : zoom === 17 ? 10 : 12;
      const west = bounds.getWest();
      const south = bounds.getSouth();
      const cellWidth = Math.max((bounds.getEast() - west) / cols, 1e-6);
      const cellHeight = Math.max((bounds.getNorth() - south) / rows, 1e-6);
      const buckets = new Map<string, { lead: PlantPin; totalCount: number; sumLat: number; sumLon: number; weight: number }>();
      for (const pin of visible) {
        const cx = Math.min(cols - 1, Math.max(0, Math.floor((pin.longitude - west) / cellWidth)));
        const cy = Math.min(rows - 1, Math.max(0, Math.floor((pin.latitude - south) / cellHeight)));
        const key = `${cx}:${cy}`;
        const pinCount = pin.count ?? 1;
        const current = buckets.get(key);
        if (!current) {
          buckets.set(key, {
            lead: pin,
            totalCount: pinCount,
            sumLat: pin.latitude * pinCount,
            sumLon: pin.longitude * pinCount,
            weight: pinCount,
          });
        } else {
          current.totalCount += pinCount;
          current.sumLat += pin.latitude * pinCount;
          current.sumLon += pin.longitude * pinCount;
          current.weight += pinCount;
          if (pinCount > (current.lead.count ?? 1)) current.lead = pin;
        }
      }
      pins = [...buckets.values()].map(({ lead, totalCount, sumLat, sumLon, weight }) => ({
        ...lead,
        latitude: sumLat / weight,
        longitude: sumLon / weight,
        count: totalCount > 1 ? totalCount : lead.count,
      }));
    }
    // Índice por id: antes se comparaban 7500 áreas con 400 pines (3M
    // comparaciones) en cada repintado.
    const pinIds = new Set(pins.map((pin) => pin.id));
    groupAreasRef.current = new Map(
      [...(plantGroups?.groups.areasById ?? [])].filter(([id]) => pinIds.has(id)),
    );
    memberAreasRef.current = plantGroups?.groups.areaByMemberId ?? new Map();
    const onMarkerClick = (pin: PlantPin) => {
      clearGroupArea();
      setExploreOpen(false);
      if (pin.count !== undefined && pin.count > 1) {
        const area = groupAreasRef.current.get(pin.id);
        if (area) drawArea(area.center, area.radius);
      }
      return openPlantPreview(pin);
    };
    cancelPlantFramesRef.current?.();
    const progressive = addPlantMarkersProgressively(
      map,
      hiddenSpeciesId === null ? pins : pins.filter((pin) => pin.speciesId !== hiddenSpeciesId),
      popupFor,
      onMarkerClick,
    );
    plantsLayerRef.current = progressive.layer;
    cancelPlantFramesRef.current = progressive.cancel;
    };
    repaintPlantsRef.current = paint;
    paint();
    return () => { repaintPlantsRef.current = () => undefined; };
  }, [plantGroups, lang, clearGroupArea, drawArea, openPlantPreview, t, hiddenSpeciesId, navigate]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const paint = () => {
    poisLayerRef.current?.remove();
    const bounds = map.getBounds();
    const zoom = map.getZoom();
    const layer = L.layerGroup();
    const visiblePois = pois
      .filter((poi) => bounds.contains([poi.lat, poi.lon]))
      .filter((poi) => locatedPosition === null || metersBetween(locatedPosition, { latitude: poi.lat, longitude: poi.lon }) <= radius);

    const landmarkSvg = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>';
    const makePoiIcon = (count: number) => L.divIcon({
      className: 'poi-icon',
      html: `<span class="poi-pin"><span class="poi-pin__icon">${landmarkSvg}</span>${count > 1 ? `<span class="plant-pin__count">${count}</span>` : ''}</span>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    type PoiCluster = { lat: number; lon: number; items: typeof visiblePois };
    let clusters: PoiCluster[];
    if (visiblePois.length > 8 && zoom < 18) {
      const cols = zoom <= 14 ? 4 : zoom === 15 ? 5 : zoom === 16 ? 7 : 9;
      const rows = zoom <= 14 ? 5 : zoom === 15 ? 7 : zoom === 16 ? 9 : 11;
      const west = bounds.getWest();
      const south = bounds.getSouth();
      const cellWidth = Math.max((bounds.getEast() - west) / cols, 1e-6);
      const cellHeight = Math.max((bounds.getNorth() - south) / rows, 1e-6);
      const mapBuckets = new Map<string, typeof visiblePois>();
      for (const poi of visiblePois) {
        const cx = Math.min(cols - 1, Math.max(0, Math.floor((poi.lon - west) / cellWidth)));
        const cy = Math.min(rows - 1, Math.max(0, Math.floor((poi.lat - south) / cellHeight)));
        const key = `${cx}:${cy}`;
        const list = mapBuckets.get(key);
        if (list) list.push(poi);
        else mapBuckets.set(key, [poi]);
      }
      clusters = [...mapBuckets.values()].map((items) => ({
        lat: items.reduce((sum, item) => sum + item.lat, 0) / items.length,
        lon: items.reduce((sum, item) => sum + item.lon, 0) / items.length,
        items,
      }));
    } else {
      clusters = visiblePois.map((poi) => ({ lat: poi.lat, lon: poi.lon, items: [poi] }));
    }

    clusters.forEach((cluster) => {
      const count = cluster.items.length;
      const primary = cluster.items[0]!;
      const label = count > 1
        ? `${escapeHtml(primary.name)} (+${count - 1})`
        : `${escapeHtml(primary.name)} · ${escapeHtml(formatDistance(primary.distance, lang))}`;
      const marker = L.marker([cluster.lat, cluster.lon], {
        icon: makePoiIcon(count),
        title: primary.name,
        alt: primary.name,
        zIndexOffset: 500,
      });
      marker.bindTooltip(label, {
        direction: 'top',
        offset: L.point(0, -14),
        className: 'poi-distance-label',
      });
      if (count > 1) {
        marker.on('click', () => {
          map.flyTo([cluster.lat, cluster.lon], Math.min(18, map.getZoom() + 2));
        });
      } else {
        marker.on('click', () => {
          setExploreOpen(false);
          setMapControlsOpen(false);
          setPreviewPlant(null);
          openPoiFicha(primary);
        });
      }
      marker.addTo(layer);
    });
    poisLayerRef.current = layer.addTo(map);
    };
    repaintPoisRef.current = paint;
    paint();
    return () => { repaintPoisRef.current = () => undefined; poisLayerRef.current?.remove(); };
  }, [pois, t, lang, locatedPosition, radius]);

  // Permiso concedido pero sin posición (p. ej. escritorio sin GPS): no dejar
  // el mapa vacío esperando indefinidamente. Tras 4 s se carga el inventario
  // completo desde Valencia, igual que en el caso sin GPS.
  useEffect(() => {
    // Aventura usa un radio fijo de 1 km: sin posición no hay nada que cargar.
    if (mode === 'aventura') return;
    if (locationPermission !== 'granted' || locatedPosition !== null) return;
    if (plantsLoadingRef.current || plantsRef.current !== null) return;
    const timer = setTimeout(() => {
      if (plantsLoadingRef.current || plantsRef.current !== null) return;
      loadPlantsRef.current({ latitude: VALENCIA.latitude, longitude: VALENCIA.longitude });
    }, 4000);
    return () => clearTimeout(timer);
  }, [locationPermission, locatedPosition, mode]);

  // Comercios patrocinadores: se piden una vez (viven en las rutas) y se pintan
  // como los POIs, pero en rosa/morado y sin ficha: solo su etiqueta al tocar.
  useEffect(() => {
    const controller = new AbortController();
    fetchSponsors(controller.signal)
      .then(setSponsors)
      .catch(() => { if (!controller.signal.aborted) setSponsors([]); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const paint = () => {
      sponsorsLayerRef.current?.remove();
      const layer = L.layerGroup();
      // Igual que los POIs: los comercios están siempre dibujados en el mapa.
      sponsors.forEach((sponsor) => {
          const point = { latitude: sponsor.latitude, longitude: sponsor.longitude };
          const distance = locatedPosition !== null ? metersBetween(locatedPosition, point) : null;
          const label = distance === null
            ? sponsor.businessName
            : `${sponsor.businessName} · ${escapeHtml(formatDistance(distance, lang))}`;
          const marker = L.marker([sponsor.latitude, sponsor.longitude], {
            icon: createSponsorStopIcon(), title: label, alt: label, zIndexOffset: 1000,
          }).bindTooltip(label, { direction: 'top', offset: L.point(0, -8), className: 'poi-distance-label' });
          marker.on('click', () => marker.openTooltip());
          marker.addTo(layer);
        });
      sponsorsLayerRef.current = layer.addTo(map);
    };
    repaintSponsorsRef.current = paint;
    paint();
    return () => { repaintSponsorsRef.current = () => undefined; sponsorsLayerRef.current?.remove(); };
  }, [sponsors, lang, locatedPosition, radius]);

  // «Ver en el mapa» (ficha, RF3): centra el ejemplar más cercano de la especie
  // pedida por parámetro y pinta su área; si no hay ninguno dentro del radio
  // del modo, avisa. Un solo uso: el parámetro se limpia al atenderlo, y se
  // espera a tener posición y plantas cercanas cargadas.
  useEffect(() => {
    const verRaw = searchParams.get('verEspecie');
    if (verRaw === null || !/^\d+$/.test(verRaw)) return;
    // Con parque (`?zona=`) lo atiende el filtro de especie del parque.
    if (selectedZone !== null) return;
    const neighborhood = searchParams.get('barrio');
    // Punto concreto (p. ej. la planta que avisa el compañero): tras pintar la especie el mapa se
    // centra ahí en lugar de encuadrar todos sus ejemplares de la ciudad.
    const latRaw = searchParams.get('lat');
    const lonRaw = searchParams.get('lon');
    const focusPoint: L.LatLngTuple | null = latRaw !== null && lonRaw !== null && Number.isFinite(Number(latRaw)) && Number.isFinite(Number(lonRaw))
      ? [Number(latRaw), Number(lonRaw)]
      : null;
    const requestId = ++speciesFocusRequestRef.current;
    // El GPS puede seguir actualizando la ubicación, pero no debe recentrar el
    // mapa mientras se está mostrando la selección solicitada desde la ficha.
    followUserRef.current = false;
    keepBothVisibleRef.current = false;
    // Limpiar solo verEspecie: si venía con verRuta, la ruta sigue pintada.
    const next = new URLSearchParams(searchParams);
    next.delete('verEspecie');
    next.delete('lat');
    next.delete('lon');
    setSearchParams(next, { replace: true });
    const speciesId = Number(verRaw);
    selectedSpeciesLayerRef.current?.remove();
    setFocusMessage('');
    setSelectedSpeciesLocationCount(0);
    setFocusLoading(true);
    Promise.all([getSpeciesDetail(speciesId, lang), getSpeciesLocations(speciesId, lang)])
      .then(([species, locations]) => {
        if (requestId !== speciesFocusRequestRef.current) return;
        selectedSpeciesLayerRef.current?.remove();
        const name = commonNameFor(species.names, lang) ?? species.scientificName;
        setSelectedSpeciesName(neighborhood ? `${name} · ${neighborhood}` : name);
        setHiddenSpeciesId(speciesId);
        const matchingLocations = neighborhood
          ? locations.filter((location) => normalizeLocationName(location.neighborhood ?? location.district ?? '') === normalizeLocationName(neighborhood))
          : locations;
        const locationPins: PlantPin[] = matchingLocations
          .filter((location) => Number.isFinite(location.latitude) && Number.isFinite(location.longitude))
          .map((location) => ({
          id: location.id, speciesId, displayName: name, scientificName: species.scientificName,
          latitude: location.latitude, longitude: location.longitude, identified: true,
        }));
        setSelectedSpeciesLocationCount(locationPins.length);
        if (locationPins.length === 0) {
          setFocusMessage(neighborhood
            ? t('map.noNeighborhoodLocations', { name: neighborhood })
            : t('map.noSpeciesLocations'));
          setFocusLoading(false);
          return;
        }
        const map = mapRef.current;
        if (!map) {
          setFocusLoading(false);
          return;
        }
        const pins = groupSelectedLocations(locationPins);
        selectedSpeciesLayerRef.current = addSpeciesLocationMarkers(map, pins, openPlantPreview);
        if (focusPoint) map.setView(focusPoint, 17);
        else map.fitBounds(L.latLngBounds(locationPins.map((pin): L.LatLngTuple => [pin.latitude, pin.longitude])), { padding: [56, 56], maxZoom: 17 });
        setFocusLoading(false);
      })
      .catch((error) => {
        console.error(`No se han podido mostrar las ubicaciones de la especie ${speciesId}`, error);
        if (requestId === speciesFocusRequestRef.current) {
          setFocusMessage(t('map.speciesLocationsError'));
          setFocusLoading(false);
        }
      });
  }, [searchParams, setSearchParams, lang, openPlantPreview, t, selectedZone]);

  const clearSpeciesSelection = () => {
    speciesFocusRequestRef.current += 1;
    selectedSpeciesLayerRef.current?.remove();
    selectedSpeciesLayerRef.current = null;
    setSelectedSpeciesName('');
    setSelectedSpeciesLocationCount(0);
    setHiddenSpeciesId(null);
    setFocusLoading(false);
    setFocusMessage('');
  };

  // Ejemplares de la especie elegida dentro del parque: se piden las plantas de
  // la zona (o su copia descargada) y se queda solo con esa especie.
  useEffect(() => {
    setZoneSpecies(null);
    setZoneSpeciesFailed(false);
    if (selectedZone === null || zoneSpeciesId === null) return;
    const controller = new AbortController();
    fetchGreenAreaPlants(selectedZone, lang, controller.signal)
      .then((zonePlants) => {
        if (controller.signal.aborted) return;
        const pins: PlantPin[] = zonePlants
          .filter((plant) => plant.speciesId === zoneSpeciesId)
          .map((plant) => ({
            id: plant.id,
            displayName: plant.displayName,
            scientificName: plant.scientificName ?? plant.reportedScientificName,
            latitude: plant.latitude,
            longitude: plant.longitude,
            identified: true,
            speciesId: plant.speciesId,
            greenAreaId: plant.greenAreaId,
          }));
        setZoneSpecies({ name: pins[0]?.displayName ?? '', pins });
      })
      .catch(() => {
        if (!controller.signal.aborted) setZoneSpeciesFailed(true);
      });
    return () => controller.abort();
  }, [selectedZone, zoneSpeciesId, lang]);

  // Encuadra los ejemplares elegidos (y no todo el parque) para verlos de un vistazo.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !zoneSpecies || zoneSpecies.pins.length === 0) return;
    followUserRef.current = false;
    keepBothVisibleRef.current = false;
    const bounds = L.latLngBounds(zoneSpecies.pins.map((pin) => [pin.latitude, pin.longitude] as [number, number]));
    map.fitBounds(bounds, { padding: [64, 64], maxZoom: 18 });
  }, [zoneSpecies, greenAreasVersion]);

  const clearSpeciesFilter = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('verEspecie');
    // Con los parques ocultos, quitar el filtro no debe volver a dibujarlos ni
    // encuadrar el parque: se suelta también la zona.
    if (zoneLayerHidden) params.delete('zona');
    setSearchParams(params, { replace: true });
  };

  // Sincroniza el progreso persistido al cambiar de ruta o al reiniciar desde catálogo/ficha.
  useEffect(() => {
    const sync = () => {
      setApproachingStateId(loadApproachingRouteId());
      const next = routeId !== null ? loadTrackingProgress(routeId) : null;
      if (next !== null && !next.completed) {
        setCompletedBanner(null);
      } else {
        setCompletedBanner((prev) => (prev && prev.routeId !== routeId ? null : prev));
      }
      setActiveRoute((prev) => {
        if (prev === next) return prev;
        if (
          prev !== null && next !== null &&
          prev.routeId === next.routeId &&
          prev.startedAt === next.startedAt &&
          prev.currentStop === next.currentStop &&
          prev.completed === next.completed &&
          prev.percent === next.percent &&
          prev.discoveredStopIds.length === next.discoveredStopIds.length &&
          prev.discoveredStopIds.every((id, index) => id === next.discoveredStopIds[index])
        ) {
          return prev;
        }
        return next;
      });
    };
    sync();
    window.addEventListener(ROUTE_PROGRESS_EVENT, sync);
    return () => window.removeEventListener(ROUTE_PROGRESS_EVENT, sync);
  }, [routeId]);

  const activeRouteDetail = loadedRoute && loadedRoute.id === routeId ? loadedRoute : null;
  const displayProgress = activeRoute ?? (completedBanner && completedBanner.routeId === routeId ? completedBanner.progress : null);
  const trackingActive = displayProgress !== null && displayProgress.routeId === routeId;
  const derivedProgress = useMemo(
    () => (trackingActive && activeRouteDetail ? deriveRouteProgress(displayProgress, activeRouteDetail.stops) : null),
    [trackingActive, displayProgress, activeRouteDetail],
  );
  const stopStatesKey = derivedProgress ? derivedProgress.stopStates.join(',') : '';
  const stableStopStates = useMemo(
    () => (stopStatesKey ? (stopStatesKey.split(',') as StopProgressState[]) : undefined),
    [stopStatesKey],
  );

  // «Ver en el mapa» desde la ficha de ruta: carga el detalle una vez y encuadra
  // el recorrido sin volver a mover el mapa cuando progresan las paradas.
  useEffect(() => {
    routeAbortRef.current?.abort();
    routeAbortRef.current = null;
    setLoadedRoute(null);
    setRouteLoadError(null);
    if (routeId === null) return;
    // La ruta manda sobre la vista: que el GPS no recentre el mapa en el
    // usuario al pintarla (el usuario sí puede arrastrar el mapa después).
    followUserRef.current = false;
    keepBothVisibleRef.current = false;
    setPaintedRoute(routeId);
    const controller = new AbortController();
    routeAbortRef.current = controller;
    fetchRouteDetail(routeId, controller.signal)
      .then((route) => {
        if (controller.signal.aborted) return;
        setLoadedRoute(route);
        const map = mapRef.current;
        if (map) fitRouteBounds(map, route);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setRouteLoadError(
          error instanceof RouteUnavailableOfflineError
            ? tRef.current('routeOffline.unavailable')
            : tRef.current('routes.error'),
        );
      });
    return () => {
      controller.abort();
    };
  }, [routeId]);

  // Pinta y actualiza la capa del recorrido según el estado de las paradas
  // (descubierta / siguiente / pendiente) sin alterar el zoom actual del mapa.
  useEffect(() => {
    if (routeLayerRef.current) {
      routeLayerRef.current.remove();
      routeLayerRef.current = null;
    }
    const map = mapRef.current;
    if (!map || !activeRouteDetail) return;
    const layer = addRouteOverlay(map, activeRouteDetail, {
      onOpenStop: (stop) => {
        if (stop.kind !== 'planta') return;
        onOpenPlantRef.current?.(routeStopToPlantPin(stop));
      },
      stopStates: stableStopStates,
    });
    routeLayerRef.current = layer;
    return () => {
      if (routeLayerRef.current) {
        routeLayerRef.current.remove();
        routeLayerRef.current = null;
      }
    };
  }, [activeRouteDetail, stableStopStates]);

  // «Cómo llegar al inicio»: se pide el tramo al activar `irAlInicio`; la
  // distancia y el tiempo restantes se recalculan localmente con cada posición.
  useEffect(() => {
    accessLayerRef.current?.remove();
    accessLayerRef.current = null;
    setAccessInfo(null);
    const from = userCoords ?? locatedPosition;
    if (!accessActive || routeId === null || from === null) return;
    const controller = new AbortController();
    fetchRouteAccess(routeId, from, controller.signal)
      .then((info) => {
        if (controller.signal.aborted) return;
        setAccessInfo(info);
        const map = mapRef.current;
        if (!map) return;
        const layer = L.layerGroup();
        L.polyline(info.path.map((point) => [point.latitude, point.longitude]), {
          color: '#c58a31', weight: 4, dashArray: '6 6', interactive: false,
        }).addTo(layer);
        accessLayerRef.current = layer.addTo(map);
      })
      .catch(() => { if (!controller.signal.aborted) setAccessInfo(null); });
    return () => {
      controller.abort();
      accessLayerRef.current?.remove();
      accessLayerRef.current = null;
    };
  }, [accessActive, routeId, userCoords !== null || locatedPosition !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const livePosition = userCoords ?? locatedPosition;
  const accessRemaining = accessInfo && livePosition
    ? metersBetween(livePosition, accessInfo.start)
    : accessInfo?.distanceMeters ?? null;
  const accessRemainingSeconds = accessInfo && accessRemaining !== null
    ? Math.round(accessInfo.durationSeconds * accessRemaining / Math.max(accessInfo.distanceMeters, 1))
    : null;

  // Marca la ruta en estado «yendo al inicio» para que el catálogo la muestre en curso.
  useEffect(() => {
    if (!accessActive || routeId === null) return;
    if (loadRouteProgress(routeId)?.completed === true) return;
    if (loadApproachingRouteId() !== routeId) {
      setApproachingRouteId(routeId);
    }
  }, [accessActive, routeId]);

  useEffect(() => {
    if (!accessActive || routeId === null) {
      autoStartedRouteRef.current = null;
    }
  }, [accessActive, routeId]);

  // Autoarranque idempotente al acercarse a ≤ 50 m de la primera parada.
  useEffect(() => {
    if (!accessActive || routeId === null || !activeRouteDetail || !livePosition) return;
    if (autoStartedRouteRef.current === routeId) return;
    const firstStop = activeRouteDetail.stops[0] ?? activeRouteDetail.start;
    if (metersBetween(livePosition, firstStop) > ARRIVAL_RADIUS_M) return;

    const existing = loadRouteProgress(routeId);
    if (existing?.completed === true) return;

    autoStartedRouteRef.current = routeId;
    accessLayerRef.current?.remove();
    accessLayerRef.current = null;
    setAccessInfo(null);

    if (existing) {
      saveRouteProgress(existing);
      setApproachingRouteId(null);
      setApproachingStateId(null);
      setActiveRoute(existing);
    } else {
      const started = startRouteProgress(routeId);
      setApproachingStateId(null);
      setActiveRoute(started);
    }

    if (searchParamsRef.current.has('irAlInicio')) {
      const next = new URLSearchParams(searchParamsRef.current);
      next.delete('irAlInicio');
      setSearchParams(next, { replace: true });
    }
  }, [accessActive, routeId, activeRouteDetail, livePosition, setSearchParams]);

  function cancelAccess() {
    autoStartedRouteRef.current = null;
    accessLayerRef.current?.remove();
    accessLayerRef.current = null;
    setAccessInfo(null);
    if (routeId !== null) {
      cancelRouteProgress(routeId);
    } else {
      setApproachingRouteId(null);
    }
    setApproachingStateId(null);
    setActiveRoute(null);
    const next = new URLSearchParams(searchParams);
    next.delete('irAlInicio');
    setSearchParams(next, { replace: true });
  }

  // Seguimiento de paradas por proximidad GPS (NM-20): al acercarse a una parada
  // pendiente dentro de ARRIVAL_RADIUS_M, se marca descubierta y se persiste.
  useEffect(() => {
    if (!trackingActive || !activeRoute || !activeRouteDetail || !livePosition) return;
    if (activeRoute.completed || activeRouteDetail.stops.length === 0) return;
    const reached: number[] = [];
    activeRouteDetail.stops.forEach((stop, index) => {
      if (metersBetween(livePosition, stop) <= ARRIVAL_RADIUS_M) {
        reached.push(index);
      }
    });
    if (reached.length === 0) return;
    const updated = markStopsDiscovered(activeRoute, activeRouteDetail.stops, reached);
    if (updated === activeRoute) return;
    setActiveRoute(updated);
    saveRouteProgress(updated);
  }, [trackingActive, activeRoute, activeRouteDetail, livePosition]);

  // Al completar la ruta, cierra de inmediato la sesión activa en storage
  // (borra solo `naturemaps:activeRoute`, conserva `completed: true` en el
  // catálogo) y mantiene el aviso visible en estado local durante 10 s.
  useEffect(() => {
    if (accessActive) return;
    if (activeRoute === null || activeRoute.routeId !== routeId || !derivedProgress?.completed || routeId === null) return;
    setCompletedBanner({ routeId, progress: { ...activeRoute, completed: true, percent: 100 } });
    finishRouteProgress(routeId);
  }, [accessActive, activeRoute, derivedProgress?.completed, routeId]);

  // Tras 10 s sale del seguimiento limpiando mapa, tarjetas y `?verRuta`; si se
  // desmonta antes, cancela el temporizador y limpia la ruta pintada si no sigue activa.
  useEffect(() => {
    if (!completedBanner) return;
    const finishedId = completedBanner.routeId;
    const timer = setTimeout(() => {
      setCompletedBanner(null);
      clearPaintedRoute();
      setActiveRoute(null);
      setSavedRouteId(null);
      setLoadedRoute(null);
      if (searchParamsRef.current.has('verRuta') || searchParamsRef.current.has('irAlInicio')) {
        const next = new URLSearchParams(searchParamsRef.current);
        next.delete('verRuta');
        next.delete('irAlInicio');
        setSearchParams(next, { replace: true });
      }
    }, COMPLETED_DISMISS_MS);
    return () => {
      clearTimeout(timer);
      const currentActive = loadActiveRouteProgress();
      if (
        getPaintedRoute() === finishedId &&
        (!currentActive || currentActive.routeId !== finishedId || currentActive.completed)
      ) {
        clearPaintedRoute();
      }
    };
  }, [completedBanner, setSearchParams]);

  // «Reanudar ruta» (PA2): centra en la ubicación actual si hay GPS o en la
  // siguiente parada pendiente, conservando el progreso acumulado.
  function resumeRoute() {
    const map = mapRef.current;
    if (!map) return;
    followUserRef.current = false;
    keepBothVisibleRef.current = false;
    const target = (!gpsSignalLost ? livePosition : null) ?? derivedProgress?.nextStop ?? activeRouteDetail?.start ?? null;
    if (!target) return;
    const reduceMotion = typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    map.setView([target.latitude, target.longitude], Math.max(map.getZoom(), 16), { animate: !reduceMotion });
  }

  const clearRoute = () => {
    autoStartedRouteRef.current = null;
    accessLayerRef.current?.remove();
    accessLayerRef.current = null;
    setAccessInfo(null);
    if (routeId !== null) {
      cancelRouteProgress(routeId);
    } else {
      setApproachingRouteId(null);
    }
    setApproachingStateId(null);
    setCompletedBanner(null);
    setActiveRoute(null);
    setLoadedRoute(null);
    setRouteLoadError(null);
    clearPaintedRoute();
    setSavedRouteId(null);
    if (searchParams.has('verRuta') || searchParams.has('irAlInicio')) {
      const next = new URLSearchParams(searchParams);
      next.delete('verRuta');
      next.delete('irAlInicio');
      setSearchParams(next, { replace: true });
    }
  };

  // El área de búsqueda sigue al radio aunque cambie el modo o el deslizador.
  // El área de búsqueda sigue el radio configurado en Ajustes.
  useEffect(() => {
    searchAreaCircleRef.current?.setRadius(radius);
  }, [radius]);

  const selectPlace = (place: PlaceResult) => {
    const target: Coordinates = {
      latitude: Number(place.lat),
      longitude: Number(place.lon),
    };
    setQuery(place.display_name);
    setSearchResults([]);
    setSearchError('');

    const map = mapRef.current;
    if (!map) return;
    const point: L.LatLngExpression = [target.latitude, target.longitude];
    const alt = t('map.placeAlt', { name: place.display_name });
    if (searchedPlaceMarkerRef.current) {
      searchedPlaceMarkerRef.current.setLatLng(point);
      searchedPlaceMarkerRef.current.options.title = place.display_name;
      searchedPlaceMarkerRef.current.options.alt = alt;
    } else {
      searchedPlaceMarkerRef.current = L.marker(point, {
        icon: searchedPlaceIcon,
        title: place.display_name,
        alt,
      }).addTo(map);
    }
    searchedPlaceMarkerRef.current
      .unbindTooltip()
      .bindTooltip(place.display_name, { direction: 'top', offset: L.point(0, -12) });
    searchedPlaceMarkerRef.current.getElement()?.setAttribute('title', place.display_name);
    searchedPlaceMarkerRef.current.getElement()?.setAttribute('aria-label', alt);

    followUserRef.current = false;
    keepBothVisibleRef.current = true;
    const current = currentPositionRef.current;
    const zoom = current ? zoomToKeepUserAndPlaceVisible(map, current, L.latLng(point)) : 16;
    map.flyTo(point, zoom);
  };

  const handleSearchSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const searchTerm = query.trim();
    if (searchTerm.length < 3 || isSubmittingSearch) return;

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearchResults([]);
    setSearchError('');
    setIsSubmittingSearch(true);

    try {
      const wait = Math.max(0, 1000 - (Date.now() - lastNominatimSearchAt.current));
      if (wait > 0) await new Promise((resolve) => window.setTimeout(resolve, wait));
      if (controller.signal.aborted) return;
      lastNominatimSearchAt.current = Date.now();

      const params = new URLSearchParams({
        format: 'jsonv2',
        limit: '6',
        addressdetails: '1',
        'accept-language': lang === 'va' ? 'ca' : lang,
      });
      const trailingNumber = searchTerm.match(
        /^(.+?)[,\s]+(\d{1,4}[A-Za-z]?(?:\/\d{1,4})?)(?:\s*,\s*(.+))?$/,
      );
      const leadingNumber = searchTerm.match(
        /^(\d{1,4}[A-Za-z]?)\s+((?:calle|carrer|avenida|av\.?|plaza|plaça|paseo|passeig|ronda|camino|camí|passatge)\b.*)$/i,
      );
      const addressMatch = trailingNumber ?? leadingNumber;
      if (addressMatch) {
        const number = trailingNumber ? trailingNumber[2] : leadingNumber?.[1];
        const street = trailingNumber ? trailingNumber[1] : leadingNumber?.[2];
        const city = trailingNumber?.[3];
        if (number && street) params.set('street', `${number} ${street}`);
        if (city) params.set('city', city);
      } else {
        params.set('q', searchTerm);
      }

      const visibleArea = mapRef.current?.getBounds();
      if (visibleArea) {
        params.set(
          'viewbox',
          [
            visibleArea.getWest(),
            visibleArea.getNorth(),
            visibleArea.getEast(),
            visibleArea.getSouth(),
          ].join(','),
        );
      }
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        { signal: controller.signal },
      );
      if (!response.ok) throw new Error(t('map.searchError'));
      const places = (await response.json()) as PlaceResult[];
      if (places.length === 0) {
        setSearchError(
          addressMatch ? t('map.searchNoNumber') : t('map.searchNoResults'),
        );
      } else {
        setSearchResults(places);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setSearchError(
          error instanceof Error ? error.message : t('map.searchErrorGeneric'),
        );
      }
    } finally {
      if (searchAbortRef.current === controller) {
        searchAbortRef.current = null;
        setIsSubmittingSearch(false);
      }
    }
  };

  const clearSearch = () => {
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    setIsSubmittingSearch(false);
    setQuery('');
    setSearchResults([]);
    setSearchError('');
    searchedPlaceMarkerRef.current?.remove();
    searchedPlaceMarkerRef.current = null;
  };

  const updateQuery = (value: string) => {
    if (isSubmittingSearch) {
      searchAbortRef.current?.abort();
      searchAbortRef.current = null;
      setIsSubmittingSearch(false);
    }
    setQuery(value);
    if (!value.trim()) clearSearch();
  };

  const centerOnUser = () => {
    const map = mapRef.current;
    keepBothVisibleRef.current = false;
    // Si todavía no hay posición, la primera que llegue centra el mapa.
    followUserRef.current = true;
    if (currentPositionRef.current && map) {
      const { latitude, longitude } = currentPositionRef.current;
      map.flyTo([latitude, longitude], Math.max(map.getZoom(), 16));
      followUserRef.current = false;
      return;
    }
    navigator.geolocation?.getCurrentPosition(updateUserLocation, () => {}, {
      enableHighAccuracy: true,
      timeout: 15_000,
    });
  };

  const centerOnPlant = () => {
    const map = mapRef.current;
    if (!map) return;
    followUserRef.current = false;
    keepBothVisibleRef.current = false;

    const selectedLayer = selectedSpeciesLayerRef.current;
    if (selectedLayer) {
      let targetLatLng: L.LatLng | null = null;
      const refPoint = currentPositionRef.current
        ? L.latLng(currentPositionRef.current.latitude, currentPositionRef.current.longitude)
        : map.getCenter();
      let bestDist = Number.POSITIVE_INFINITY;
      selectedLayer.eachLayer((layer) => {
        if ('getLatLng' in layer && typeof (layer as L.Marker).getLatLng === 'function') {
          const ll = (layer as L.Marker).getLatLng();
          const d = refPoint.distanceTo(ll);
          if (d < bestDist) {
            bestDist = d;
            targetLatLng = ll;
          }
        }
      });
      if (targetLatLng) {
        map.flyTo(targetLatLng, Math.max(map.getZoom(), 17));
        return;
      }
    }

    const candidates = areaPlants && areaPlants.length > 0
      ? areaPlants
      : plantGroups?.groups.pins ?? [];
    if (candidates.length > 0) {
      const refLat = currentPositionRef.current?.latitude ?? map.getCenter().lat;
      const refLon = currentPositionRef.current?.longitude ?? map.getCenter().lng;
      const nearest = candidates.reduce((best, item) => {
        const bestDist = Math.hypot(best.latitude - refLat, best.longitude - refLon);
        const itemDist = Math.hypot(item.latitude - refLat, item.longitude - refLon);
        return itemDist < bestDist ? item : best;
      }, candidates[0]!);
      map.flyTo([nearest.latitude, nearest.longitude], Math.max(map.getZoom(), 17));
      return;
    }

    centerOnUser();
  };

  // «Explorar cerca»: reutiliza los grupos ya calculados para el mapa (agrupar
  // 67k plantas de nuevo en cada render era lo que congelaba la interfaz) y
  // muestra solo los primeros 100; el mapa es la vista completa.
  const explorePlants = useMemo(() => {
    if (!exploreOpen) return [];
    if (areaPlants !== null) {
      // El backend ya devuelve por distancia: recortar antes de agrupar evita
      // procesar las 67k plantas para mostrar solo los primeros 100 artículos.
      const closest = areaPlants.slice(0, 300);
      return locatedPosition !== null ? groupNearbyPlants(closest).pins.slice(0, 100) : closest.slice(0, 100);
    }
    const groups = plantGroups?.groups.pins;
    if (!groups) return [];
    return [...groups]
      .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
      .slice(0, 100);
  }, [areaPlants, plantGroups, locatedPosition, exploreOpen]);

  // La zona usa su propio estado: solo alimenta esta segunda lista.
  const zoneExplorePlants = useMemo(() => {
    if (!exploreOpen || zonePlants === null) return [];
    const closest = zonePlants.slice(0, 300);
    return locatedPosition !== null ? groupNearbyPlants(closest).pins.slice(0, 100) : closest.slice(0, 100);
  }, [zonePlants, locatedPosition, exploreOpen]);

  const locateExploreItem = (point: Coordinates) => {
    const map = mapRef.current;
    if (!map) return;
    const position: L.LatLngExpression = [point.latitude, point.longitude];
    map.flyTo(position, Math.max(map.getZoom(), 17));
    locatedItemRef.current?.remove();
    locatedItemRef.current = L.circle(position, {
      radius: 18,
      className: 'explore-target-highlight',
      interactive: false,
    }).addTo(map);
  };

  const trackingCardVisible = !accessActive && trackingActive && activeRouteDetail !== null && derivedProgress !== null;
  const hasTopRouteCard = accessInfo !== null || trackingCardVisible;
  const visiblePlantProgress =
    plantProgress ?? (initialPlantsPending && locationPermission !== 'prompt' && !plantsFailed ? { loaded: 0, total: 0 } : null);
  const plantProgressIndeterminate = visiblePlantProgress !== null && visiblePlantProgress.total === 0;
  const plantProgressContent = visiblePlantProgress ? (
    <>
      {showPlantToast && (
        <span
          key={toastKey}
          role="status"
          className={`catalog-nav-glass rounded-full px-3.5 py-2 text-caption font-semibold text-catalog-dark ${toastExiting ? 'plant-progress-card--leaving' : 'plant-progress-card--entering'}`}
        >
          {t('map.loadingPlants')}
        </span>
      )}
      <button
        type="button"
        onClick={openPlantToast}
        aria-label={t('map.loadingPlants')}
        className="plant-progress-ring catalog-nav-glass"
        title={t('map.loadingPlants')}
      >
        <svg
          viewBox="0 0 36 36"
          className={`h-7 w-7 ${plantProgressIndeterminate ? 'animate-spin' : '-rotate-90'}`}
          aria-hidden="true"
        >
          <circle cx="18" cy="18" r="15" fill="none" stroke="oklch(1 0 0 / 0.55)" strokeWidth="3.5" />
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={2 * Math.PI * 15}
            strokeDashoffset={
              plantProgressIndeterminate
                ? 2 * Math.PI * 15 * 0.65
                : 2 * Math.PI * 15 * (1 - Math.min(1, visiblePlantProgress.loaded / Math.max(visiblePlantProgress.total, 1)))
            }
          />
        </svg>
      </button>
    </>
  ) : null;

  return (
    <section
      className="relative h-full min-h-0 overflow-hidden bg-app"
      aria-label={t('map.title')}
    >
      <div
        ref={mapElementRef}
        onClick={(event) => {
          setExploreOpen(false);
          setMapControlsOpen(false);
          setRadiusOpen(false);
          if (!(event.target as HTMLElement | null)?.closest('.leaflet-marker-icon, .leaflet-interactive')) {
            setPreviewPlant(null);
          }
        }}
        className="absolute inset-0 h-full w-full"
      />

      {/* Indicador de carga: círculo verde arriba a la derecha que se va
          completando, con una tarjeta a su izquierda que se retira en 3 s.
          No bloquea el mapa: se puede arrastrar mientras carga. */}
      {!hasTopRouteCard && plantProgressContent && (
        <div className="absolute right-4 top-20 z-[1060] flex items-center gap-2">
          {plantProgressContent}
        </div>
      )}

      {radiusOpen && mode !== 'aventura' && (
        <div
          role="dialog"
          aria-label={t('settings.mapRadius')}
          className="preview-card-down catalog-nav-glass absolute top-20 inset-x-4 z-[1065] mx-auto max-w-[360px] rounded-3xl px-4 py-3.5 text-catalog-dark"
        >
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="map-nearby-radius" className="text-small font-semibold text-catalog-dark">
              {t('settings.mapRadius')}
            </label>
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-catalog-teal/15 px-2.5 py-0.5 text-caption font-bold tabular-nums whitespace-nowrap text-catalog-dark">
                {formatDistance(radius, lang)}
              </span>
              <button
                type="button"
                onClick={() => setRadiusOpen(false)}
                aria-label={t('map.exploreClose')}
                className="grid size-7 place-items-center rounded-full text-catalog-dark/80 transition hover:bg-catalog-soft/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
          <input
            id="map-nearby-radius"
            type="range"
            min={NEARBY_RADIUS_MIN}
            max={NEARBY_RADIUS_MAX}
            step={NEARBY_RADIUS_STEP}
            value={sliderRadius}
            onChange={(event) => {
              const value = Number(event.target.value);
              setSliderRadius(value);
              saveNearbyRadius(value);
            }}
            className="mt-3 w-full accent-catalog-teal"
          />
          <div className="mt-1 flex justify-between text-[11px] font-medium tabular-nums text-catalog-dark/70">
            <span>{formatDistance(NEARBY_RADIUS_MIN, lang)}</span>
            <span>{formatDistance(NEARBY_RADIUS_MAX, lang)}</span>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setRadiusOpen(false);
          setExploreOpen((open) => !open);
        }}
        aria-expanded={exploreOpen}
        className="catalog-nav-glass absolute bottom-[calc(max(16px,env(safe-area-inset-bottom,0px)+8px)+66px)] left-1/2 z-[1000] flex min-h-12 -translate-x-1/2 items-center gap-2 rounded-full px-5 text-body font-semibold text-catalog-dark transition-[transform,background-color] hover:bg-catalog-soft/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
      >
        {exploreOpen ? <ChevronDown size={18} /> : <ChevronUp size={18} />} {t('map.explore')}
      </button>

      <div
        role="toolbar"
        aria-label={t('map.title')}
        className="pointer-events-none absolute right-4 bottom-[calc(max(16px,env(safe-area-inset-bottom,0px)+8px)+66px)] z-[1000] flex flex-col items-center gap-2"
      >
        <div
          className={`flex flex-col items-center gap-2 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
            mapControlsOpen
              ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none translate-y-2 scale-90 opacity-0'
          }`}
        >
          {mode !== 'aventura' && (
            <button
              type="button"
              tabIndex={mapControlsOpen ? 0 : -1}
              onClick={() => {
                setPreviewPlant(null);
                setExploreOpen(false);
                setMapControlsOpen(false);
                setRadiusOpen((open) => !open);
              }}
              aria-expanded={radiusOpen}
              aria-label={`${t('settings.mapRadius')}: ${formatDistance(radius, lang)}`}
              title={`${t('settings.mapRadius')}: ${formatDistance(radius, lang)}`}
              className={`catalog-nav-glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[11px] leading-none font-bold tracking-tight tabular-nums text-catalog-dark transition-[transform,background-color] hover:bg-catalog-soft/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${
                radiusOpen ? 'ring-2 ring-catalog-teal' : ''
              }`}
            >
              {radius >= 1000 ? `${Number((radius / 1000).toFixed(1))}km` : `${radius}m`}
            </button>
          )}

          <button
            type="button"
            tabIndex={mapControlsOpen ? 0 : -1}
            onClick={centerOnPlant}
            aria-label="Centrar planta"
            title="Centrar planta"
            className="catalog-nav-glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-catalog-dark transition-[transform,background-color] hover:bg-catalog-soft/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
          >
            <Leaf size={20} aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={mapControlsOpen ? 0 : -1}
            onClick={toggleGreenAreas}
            aria-pressed={greenAreasOn}
            aria-label={greenAreasOn ? t('map.greenAreasHide') : t('map.greenAreasShow')}
            title={greenAreasOn ? t('map.greenAreasHide') : t('map.greenAreasShow')}
            className={`catalog-nav-glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-catalog-dark transition-[transform,background-color] hover:bg-catalog-soft/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${
              greenAreasOn ? 'ring-2 ring-catalog-teal' : ''
            }`}
          >
            <Trees size={20} aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={mapControlsOpen ? 0 : -1}
            onClick={centerOnUser}
            aria-label={t('map.centerAria')}
            title={t('map.centerTitle')}
            className="catalog-nav-glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-catalog-dark transition-[transform,background-color] hover:bg-catalog-soft/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
          >
            <LocateFixed size={20} aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setMapControlsOpen((open) => {
              if (open) setRadiusOpen(false);
              return !open;
            });
          }}
          aria-expanded={mapControlsOpen}
          aria-label="Controles del mapa"
          title="Controles del mapa"
          className={`catalog-nav-glass pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-catalog-dark transition-[transform,background-color] hover:bg-catalog-soft/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${
            mapControlsOpen ? 'ring-2 ring-catalog-teal' : ''
          }`}
        >
          <ChevronUp size={20} aria-hidden="true" className={`transition-transform duration-200 ${mapControlsOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <aside
        className={`absolute inset-x-0 bottom-0 z-[1050] rounded-t-3xl border-t border-white/85 bg-surface/68 shadow-[inset_0_1px_0_oklch(1_0_0/0.95),0_-12px_34px_oklch(0.25_0.04_198/0.2)] backdrop-blur-2xl backdrop-saturate-[180%] transition-transform duration-300 ${exploreOpen ? 'translate-y-0' : 'translate-y-full'}`}
        style={{ height: '62%' }}
        aria-label={t('map.explorePanel')}
      >
        <div className="flex h-full flex-col px-4 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+84px)]">
          <button
            type="button"
            onClick={() => setExploreOpen(false)}
            className="mx-auto -mt-1 mb-1 flex h-11 w-36 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
            aria-label={t('map.exploreClose')}
          >
            <span className="h-1.5 w-12 rounded-full bg-catalog-line" aria-hidden="true" />
          </button>
          <div role="tablist" aria-label={t('map.explorePanel')} className="mb-2 flex gap-2 rounded-full border border-white/70 bg-white/45 p-1 shadow-[inset_0_1px_0_oklch(1_0_0/0.85)] backdrop-blur-lg">
            <button type="button" role="tab" aria-selected={exploreTab === 'near'}
              onClick={() => setExploreTab('near')}
              className={`min-h-10 flex-1 rounded-full px-3 text-small font-semibold transition-colors ${exploreTab === 'near' ? 'catalog-nav-camera text-on-accent' : 'text-catalog-dark hover:bg-surface/60'}`}>
              {t('map.tabNear')}
            </button>
            <button type="button" role="tab" aria-selected={exploreTab === 'zone'}
              onClick={() => {
                setExploreTab('zone');
                if (zonePlants === null) {
                  const center = mapRef.current?.getCenter();
                  if (center) loadArea({ latitude: center.lat, longitude: center.lng }, radius, 'zone');
                }
              }}
              className={`min-h-10 flex-1 rounded-full px-3 text-small font-semibold transition-colors ${exploreTab === 'zone' ? 'catalog-nav-camera text-on-accent' : 'text-catalog-dark hover:bg-surface/60'}`}>
              {t('map.tabZone')}
            </button>
          </div>
          <p className="mb-2 text-center text-small font-semibold text-ink">
            {exploreTab === 'near' ? t('map.nearbyTitle') : t('map.zoneTitle')}
          </p>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {/* Cerrado = solo la estructura: montar cientos de artículos en cada
                render de progreso era el 24 % de las muestras de CPU. */}
            {exploreOpen && exploreTab === 'near' && (areaLoading ? <p role="status" className="py-8 text-center text-small text-muted">{t('map.loadingArea')}</p> : areaFailed ? <p role="status" className="py-8 text-center text-small text-danger">{t('map.areaError')}</p> : explorePlants.length === 0 && pois.length === 0 && !poiLoading ? <p className="py-8 text-center text-small text-muted">{t('map.emptyArea')}</p> : <>
              {explorePlants.slice().sort((a,b)=>(a.distance ?? 0)-(b.distance ?? 0)).map((plant) => <article key={`plant-${plant.id}`} className="border-b border-line py-2">
                <div className="flex items-center gap-2 text-small text-ink"><Leaf size={17} className="shrink-0 text-accent"/><span className="flex-1">{plant.displayName}{plant.count && plant.count > 1 ? ` · ${plant.count}` : ''}</span><span className="tabular-nums text-muted">{formatDistance(plant.distance ?? 0,lang)}</span></div>
                <div className="mt-1 flex justify-end gap-2">
                  <button type="button" onClick={() => onOpenPlant?.(plant)} className="min-h-11 rounded-control px-3 text-caption text-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{t('map.viewFicha')}</button>
                  <button type="button" onClick={() => locateExploreItem({latitude:plant.latitude,longitude:plant.longitude})} className="flex min-h-11 items-center gap-1 rounded-control px-3 text-caption font-semibold text-accent hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><LocateFixed size={14}/>{t('map.locate')}</button>
                </div>
              </article>)}
              {pois.slice().sort((a, b) => a.distance - b.distance).slice(0, 100).map((poi)=><article key={`poi-${poi.id}`} className="border-b border-line py-2">
                <div className="flex items-center gap-2 text-small text-ink"><Landmark size={17} className="shrink-0 text-warm-strong"/><span className="flex-1">{poi.name}</span><span className="tabular-nums text-muted">{formatDistance(poi.distance,lang)}</span></div>
                <div className="mt-1 flex justify-end gap-2">
                  <button type="button" onClick={() => openPoiFicha({id:poi.id,name:poi.name,distance:poi.distance,lat:poi.lat,lon:poi.lon})} className="min-h-11 rounded-control px-3 text-caption text-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{t('map.viewFicha')}</button>
                  <button type="button" onClick={() => locateExploreItem({latitude:poi.lat,longitude:poi.lon})} className="flex min-h-11 items-center gap-1 rounded-control px-3 text-caption font-semibold text-accent hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><LocateFixed size={14}/>{t('map.locate')}</button>
                </div>
              </article>)}
              {poiLoading && <p role="status" className="py-3 text-center text-caption text-muted">{t('map.loadingArea')}</p>}
            </>)}
            {exploreOpen && exploreTab === 'zone' && (zoneLoading ? <p role="status" className="py-6 text-center text-small text-muted">{t('map.loadingArea')}</p>
                : zoneFailed ? <p role="status" className="py-6 text-center text-small text-danger">{t('map.areaError')}</p>
                : zonePlants === null ? <p className="py-6 text-center text-caption text-muted">{t('map.zoneHint')}</p>
                : <>{zoneExplorePlants.slice().sort((a,b)=>(a.distance ?? 0)-(b.distance ?? 0)).map((plant) => <article key={`zone-plant-${plant.id}`} className="border-b border-line py-2">
                  <div className="flex items-center gap-2 text-small text-ink"><Leaf size={17} className="shrink-0 text-accent"/><span className="flex-1">{plant.displayName}{plant.count && plant.count > 1 ? ` · ${plant.count}` : ''}</span><span className="tabular-nums text-muted">{formatDistance(plant.distance ?? 0,lang)}</span></div>
                  <div className="mt-1 flex justify-end gap-2">
                    <button type="button" onClick={() => onOpenPlant?.(plant)} className="min-h-11 rounded-control px-3 text-caption text-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{t('map.viewFicha')}</button>
                    <button type="button" onClick={() => locateExploreItem({latitude:plant.latitude,longitude:plant.longitude})} className="flex min-h-11 items-center gap-1 rounded-control px-3 text-caption font-semibold text-accent hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><LocateFixed size={14}/>{t('map.locate')}</button>
                  </div>
                </article>)}
                {zonePois.slice().sort((a, b) => a.distance - b.distance).slice(0, 100).map((poi)=><article key={`zone-poi-${poi.id}`} className="border-b border-line py-2">
                  <div className="flex items-center gap-2 text-small text-ink"><Landmark size={17} className="shrink-0 text-warm-strong"/><span className="flex-1">{poi.name}</span><span className="tabular-nums text-muted">{formatDistance(poi.distance,lang)}</span></div>
                  <div className="mt-1 flex justify-end gap-2">
                    <button type="button" onClick={() => openPoiFicha({id:poi.id,name:poi.name,distance:poi.distance,lat:poi.lat,lon:poi.lon})} className="min-h-11 rounded-control px-3 text-caption text-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{t('map.viewFicha')}</button>
                    <button type="button" onClick={() => locateExploreItem({latitude:poi.lat,longitude:poi.lon})} className="flex min-h-11 items-center gap-1 rounded-control px-3 text-caption font-semibold text-accent hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><LocateFixed size={14}/>{t('map.locate')}</button>
                  </div>
                </article>)}
                {zonePoiLoading && <p role="status" className="py-3 text-center text-caption text-muted">{t('map.loadingArea')}</p>}
                </>)}
          </div>
        </div>
      </aside>

      {poiFicha && (() => {
        const poiKey = poiItemKey(poiFicha.name, poiFicha.id);
        const poiFavorite = isFavorite('place', poiKey);
        return (
        <div className="absolute inset-0 z-[1150] grid place-items-center bg-ink/30 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="poi-ficha-title" className="w-full max-w-sm rounded-[24px] bg-surface p-5 shadow-float ring-1 ring-black/[0.04]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-caption uppercase tracking-wider text-muted">{t('map.poiDetails')}</p>
                <h2 id="poi-ficha-title" className="mt-1 font-display text-heading font-semibold text-ink">{poiFicha.name}</h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  toggleFavorite({
                    kind: 'place',
                    itemKey: poiKey,
                    title: poiFicha.name,
                    subtitle: t('saved.placeVisited'),
                    latitude: poiFicha.lat,
                    longitude: poiFicha.lon,
                  })}
                aria-pressed={poiFavorite}
                aria-label={poiFavorite ? t('ficha.favoriteRemove') : t('ficha.favoriteAdd')}
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-catalog-dark hover:bg-catalog-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
              >
                <Heart size={19} fill={poiFavorite ? 'currentColor' : 'none'} className={poiFavorite ? 'text-danger' : 'text-catalog-dark'} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => setPoiFicha(null)} aria-label={t('map.close')} className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><X size={18}/></button>
            </div>
            <p className="mt-3 text-small text-muted">{t('map.poi')} · {formatDistance(poiFicha.distance, lang)}</p>
            <p className="mt-2 text-caption text-muted">{t('map.poiSource')}</p>
          </section>
        </div>
        );
      })()}

      <div className="absolute inset-x-0 top-0 z-[1000] px-5 pt-[calc(env(safe-area-inset-top,0px)+var(--app-top-inset)+16px)]">
        <div className="relative w-full">
          <div className="flex items-center gap-2.5">
          {canGoBack && (
            <button type="button" onClick={() => navigate(-1)} aria-label={t('common.back')} className="catalog-nav-glass flex size-12 shrink-0 items-center justify-center rounded-full text-catalog-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal">
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
          )}
          <form
            onSubmit={handleSearchSubmit}
            className="catalog-nav-glass flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-full px-5 py-1"
          >
            <Search size={20} className="shrink-0 text-catalog-dark" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(event) => updateQuery(event.target.value)}
              placeholder={t('map.searchPlaceholder')}
              aria-label={t('map.searchAria')}
              autoComplete="off"
              enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label={t('map.searchClear')}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              disabled={query.trim().length < 3 || isSubmittingSearch}
              className="min-h-11 shrink-0 rounded-control px-1 text-body font-semibold text-accent transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:text-muted-2 disabled:no-underline"
            >
              {isSubmittingSearch ? t('map.searching') : t('map.searchSubmit')}
            </button>
          </form>
          </div>

          {zoneSpeciesId !== null && (zoneSpecies !== null || zoneSpeciesFailed) && (
            <div className="mt-2 flex items-center gap-2 rounded-full bg-surface py-1 pr-1 pl-4 shadow-float" role="status">
              <Leaf size={16} className="shrink-0 text-accent" aria-hidden="true" />
              <p className="min-w-0 flex-1 truncate text-small font-semibold text-ink">
                {zoneSpeciesFailed
                  ? t('map.speciesInParkFailed')
                  : zoneSpecies!.pins.length === 0
                    ? t('map.speciesInParkNone')
                    : t('map.speciesInPark', { name: zoneSpecies!.name, count: zoneSpecies!.pins.length })}
              </p>
              <button
                type="button"
                onClick={clearSpeciesFilter}
                aria-label={t('map.speciesInParkClear')}
                title={t('map.speciesInParkClear')}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}

          {(searchResults.length > 0 || searchError) && (
            <div
              className="mt-2 overflow-hidden rounded-card bg-surface shadow-float"
              role="region"
              aria-label={t('map.resultsAria')}
            >
              {searchError && (
                <p className="p-4 text-small text-muted" role="status">
                  {searchError}
                </p>
              )}
              {searchResults.map((place) => (
                <button
                  key={`${place.lat}-${place.lon}-${place.display_name}`}
                  type="button"
                  onClick={() => selectPlace(place)}
                  className="block w-full border-b border-line px-4 py-3 text-left last:border-0 transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="block text-body font-semibold text-ink">
                    {place.name ?? place.display_name.split(',')[0]}
                    {place.address?.house_number &&
                    !place.display_name.includes(place.address.house_number)
                      ? `, ${place.address.house_number}`
                      : ''}
                  </span>
                  <span className="mt-0.5 block text-small text-muted">
                    {place.display_name}
                  </span>
                </button>
              ))}
            </div>
          )}

          {greenAreasOn && greenAreasFailed && (
            <p className="mt-2 rounded-card bg-surface p-3 text-small text-muted shadow-float" role="status">
              {t('map.greenAreasError')}
            </p>
          )}

          {(plantsFailed || focusMessage) && (
            <p className="mt-2 rounded-card bg-surface p-3 text-small text-muted shadow-float" role="status">
              {plantsFailed
                ? t('map.plantsError')
                : focusMessage}
            </p>
          )}
          {routeLoadError && (
            <p className="mt-2 rounded-card bg-surface p-3 text-small text-danger-strong shadow-float" role="alert">
              {routeLoadError}
            </p>
          )}
          {selectedSpeciesName && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-card bg-surface px-3 py-2 shadow-float" role="status">
              <span className="min-w-0 truncate text-small text-ink">
                {selectedSpeciesName}
                <span className="ml-2 text-caption tabular-nums text-muted">{t('map.selectedSpeciesLocationCount', { count: selectedSpeciesLocationCount })}</span>
              </span>
              <button type="button" onClick={clearSpeciesSelection} className="shrink-0 rounded-control px-2 py-1 text-small font-semibold text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{t('map.clearSpeciesSelection')}</button>
            </div>
          )}
          {focusLoading && (
            <p className="mt-2 rounded-card bg-surface p-3 text-small text-muted shadow-float" role="status">{t('map.loadingSpeciesLocations')}</p>
          )}
        </div>
      </div>

      {hasTopRouteCard && (
        <div data-testid="map-route-top-stack" className="pointer-events-none absolute inset-x-4 top-20 z-[1060] flex flex-col gap-2">
          {accessInfo && (
            <div className="pointer-events-auto flex flex-col gap-2">
              <div className="flex w-full items-center justify-between gap-2 rounded-full bg-surface px-3 py-2 shadow-raised">
                <span className="text-small font-semibold text-ink">
                  {t('map.accessInfo', {
                    distance: formatDistance(accessRemaining ?? 0, lang),
                    duration: formatDuration(accessRemainingSeconds ?? 0, lang),
                  })}
                </span>
                <button
                  type="button"
                  onClick={cancelAccess}
                  className="min-h-11 rounded-full px-3 text-caption font-bold text-danger"
                >
                  {t('map.cancelAccess')}
                </button>
              </div>
              {gpsSignalLost && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 rounded-card bg-surface px-3 py-2 text-caption font-semibold text-danger-strong shadow-raised"
                >
                  <MapPinOff size={14} className="shrink-0" aria-hidden="true" />
                  {t('map.signalLost')}
                </p>
              )}
            </div>
          )}

          {trackingCardVisible && activeRouteDetail && derivedProgress && (
            <>
              <div className="pointer-events-auto rounded-card bg-surface p-3 shadow-raised">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="min-w-0 truncate font-display text-body font-bold text-ink">
                    {activeRouteDetail.name}
                  </h2>
                  <span className="shrink-0 text-caption font-semibold tabular-nums text-accent">
                    {t('map.routeProgress', { percent: derivedProgress.percent })}
                  </span>
                </div>
                <p className="mt-0.5 text-caption font-semibold tabular-nums text-ink-2">
                  {t('map.routeDiscoveredCount', {
                    total: derivedProgress.totalStops,
                    discovered: derivedProgress.discoveredCount,
                  })}
                </p>
                {!derivedProgress.completed && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-muted">
                    <span>
                      {t('map.nextStop')}: {derivedProgress.nextStop?.name ?? '—'}
                    </span>
                    <span className="tabular-nums">
                      {t('map.pendingStops', { n: derivedProgress.pendingCount })}
                    </span>
                  </div>
                )}
                {gpsSignalLost && (
                  <p
                    role="alert"
                    className="mt-2 flex items-center gap-1.5 rounded-control bg-surface-2 px-2.5 py-1.5 text-caption font-semibold text-danger-strong"
                  >
                    <MapPinOff size={14} className="shrink-0" aria-hidden="true" />
                    {t('map.signalLost')}
                  </p>
                )}
              </div>
              <div className="pointer-events-none relative z-[1110]">
                {derivedProgress.completed ? (
                  <p
                    role="status"
                    className="pointer-events-auto max-w-full rounded-card border border-catalog-line bg-catalog-soft px-4 py-3 text-small leading-snug font-bold whitespace-normal break-words text-catalog-night shadow-float"
                  >
                    {t('map.routeCompleted')}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={resumeRoute}
                    className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-small font-bold text-on-accent shadow-float transition-[transform,background-color] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                  >
                    <LocateFixed size={18} aria-hidden="true" />
                    {t('map.resumeRoute')}
                  </button>
                )}
              </div>
            </>
          )}

          {plantProgressContent && (
            <div className="pointer-events-auto flex items-center gap-2 self-end">
              {plantProgressContent}
            </div>
          )}
        </div>
      )}

      {routeVisible && (
        <button
          type="button"
          onClick={clearRoute}
          aria-label={t('map.clearMap')}
          title={t('map.clearMap')}
          className="catalog-nav-glass absolute right-4 bottom-36 z-[1000] flex h-12 w-12 items-center justify-center rounded-full text-danger transition-[transform,background-color] hover:bg-danger/10 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
        >
          <Trash2 size={20} aria-hidden="true" />
        </button>
      )}

      {locationPermission === 'denied' && (
        <button
          type="button"
          onClick={() => navigate('/ajustes/permisos')}
          aria-label={t('location.retryAria')}
          title={t('location.retryAria')}
          className="catalog-nav-glass absolute right-4 bottom-52 z-[1000] flex h-12 w-12 items-center justify-center rounded-full text-warm-strong transition-[transform,background-color] hover:bg-catalog-soft/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
        >
          <MapPinOff size={20} aria-hidden="true" />
        </button>
      )}

      {locationPermission === 'prompt' && (
        <div className="absolute inset-0 z-[1100]">
          <LocationPermissionPrompt onAllow={allowLocation} onDeny={denyLocation} onBack={canGoBack ? () => navigate(-1) : undefined} />
        </div>
      )}

      {previewPlant && (
        <div
          key={previewPlant.pin.id}
          style={
            previewAnchor
              ? {
                  left: `${previewAnchor.left}px`,
                  top: previewAnchor.top !== undefined ? `${previewAnchor.top}px` : undefined,
                  bottom: previewAnchor.bottom !== undefined ? `${previewAnchor.bottom}px` : undefined,
                  transformOrigin: `${previewAnchor.arrowLeft}px ${previewAnchor.placement === 'up' ? '100%' : '0%'}`,
                }
              : undefined
          }
          className={
            previewAnchor
              ? `${previewAnchor.placement === 'up' ? 'preview-card-up' : 'preview-card-down'} absolute z-[1060] w-[236px]`
              : 'preview-card-in absolute top-1/2 left-4 z-[1060] w-[236px] -translate-y-1/2'
          }
        >
          {previewAnchor && (
            <span
              aria-hidden="true"
              style={{ left: `${previewAnchor.arrowLeft}px` }}
              className={
                previewAnchor.placement === 'up'
                  ? 'pointer-events-none absolute -bottom-1.5 z-10 size-3 -translate-x-1/2 rotate-45 border-r border-b border-white/85 bg-surface/94'
                  : 'pointer-events-none absolute -top-1.5 z-10 size-3 -translate-x-1/2 rotate-45 border-t border-l border-white/85 bg-catalog-soft'
              }
            />
          )}
          <article
            ref={previewCardRef}
            role="dialog"
            aria-label={previewPlant.commonName}
            className="relative overflow-hidden rounded-[26px] border border-white/85 bg-surface/94 shadow-[0_16px_40px_oklch(0.22_0.045_200/0.26)] backdrop-blur-xl"
          >
            <div className="relative h-32 w-full overflow-hidden bg-catalog-soft">
              {previewPlant.photoUrl ? (
                <img
                  src={previewPlant.photoUrl}
                  alt={previewPlant.commonName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="grid h-full w-full place-items-center text-catalog-teal">
                  <Sprout size={38} aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-surface via-surface/70 to-transparent"
              />
              <button
                type="button"
                onClick={() => setPreviewPlant(null)}
                aria-label={t('map.exploreClose')}
                className="liquid-glass-pill absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-full text-catalog-dark hover:bg-catalog-soft/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-2 px-4 pt-1 pb-4">
              <div className="flex items-center justify-between gap-2 text-caption text-muted">
                {previewPlant.pin.distance !== undefined ? (
                  <span className="tabular-nums">{formatDistance(previewPlant.pin.distance, lang)}</span>
                ) : <span />}
                {previewPlant.pin.count !== undefined && previewPlant.pin.count > 1 && (
                  <span className="rounded-full bg-catalog-soft px-2 py-0.5 font-bold text-catalog-dark tabular-nums">
                    ×{previewPlant.pin.count}
                  </span>
                )}
              </div>

              <h2 className="font-display text-[22px] leading-tight font-semibold text-ink text-balance">
                {previewPlant.commonName}
              </h2>

              {previewPlant.summary ? (
                <p className="line-clamp-2 text-small leading-snug text-ink-2">
                  {previewPlant.summary}
                </p>
              ) : previewPlant.scientificName ? (
                <p className="truncate text-small italic text-muted">
                  {previewPlant.scientificName}
                </p>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  const target = previewPlant.pin;
                  setPreviewPlant(null);
                  onOpenPlant?.(target);
                }}
                className="catalog-nav-camera mt-1 flex min-h-11 w-full items-center justify-center rounded-full border border-white/40 px-4 text-small font-semibold text-on-accent shadow-[inset_0_1px_0_oklch(1_0_0/0.6),0_6px_16px_-4px_oklch(0.45_0.1_200/0.38)] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
              >
                {t('map.viewFicha')}
              </button>
            </div>
          </article>
        </div>
      )}

      {selectedZone && selectedZoneBox && zoneSpeciesId === null && !dismissedDownloads.includes(selectedZone) && (
        <div className="absolute bottom-9 left-4 right-20 z-[1000]">
          <OfflineZoneCard
            groupSlug={selectedZone}
            bbox={selectedZoneBox.bbox}
            plantCount={selectedZoneBox.plants}
            floating
            onSaved={(record) => setSavedToast(record.name)}
            onClose={() => setDismissedDownloads((current) => [...current, selectedZone])}
          />
        </div>
      )}

      {savedToast !== null && (
        <div className="absolute inset-x-4 top-20 z-[1200]">
          <OfflineSavedToast name={savedToast} onClose={closeSavedToast} />
        </div>
      )}

      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-2 left-2 z-[900] rounded bg-surface/90 px-1.5 py-1 text-caption text-muted shadow-raised"
      >
        © OpenStreetMap contributors
      </a>
    </section>
  );
}

export default MapPage;
