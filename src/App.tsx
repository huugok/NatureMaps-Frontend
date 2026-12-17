import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { CameraScreen } from './components/Camera';
import type { CameraMode } from './components/Camera';
import { FullLayout } from './components/FullLayout';
import { TabLayout } from './components/TabLayout';
import { useApp } from './context/useApp';
import { useAuth } from './context/useAuth';
import { useAppFrameScale } from './hooks/useAppFrameScale';
import { Components } from './pages/Components';
import {
  FichaPlantaPage,
  FichaRoute,
  fichaDesdeIdentificacion,
} from './pages/FichaPlanta';
import type {
  FichaDetailState,
  FichaListState,
} from './pages/FichaPlanta';
import type { FichaEspecie, IdentificacionFicha } from './pages/FichaPlanta';
import { ArticlePage, Discover } from './pages/Discover';
import { GreenAreaPage } from './pages/GreenArea';
import {
  ClassLayout,
  ClassPicker,
  ClassResults,
  ClassStudents,
  ClassTest,
  CreateClass,
  OwnQuestion,
  StudentResult,
  StudentTest,
  TeacherDashboard,
  TeacherLayout,
} from './pages/Educativo';
import { Home } from './pages/Home';
import {
  AdventureAchievements,
  AdventureCatalog,
  AdventureRoutes,
  SeedHunt,
  AdventureData,
  AdventureHome,
  AdventureIntro,
  AdventureMissions,
  CaptureResultPage,
} from './pages/Adventure';
import type { CaptureResultState } from './pages/Adventure';
import { captureSpecies } from './services/adventure';
import { recordZoneHere } from './pages/Adventure/discoveredZones';
import { captureKey, saveCaptureInfo, saveCapturePhoto } from './pages/Adventure/capturePhotos';
import { FloweringPlants } from './pages/FloweringPlants';
import { ModeSelect } from './pages/ModeSelect';
import {
  HomeRedirect,
  LoginPage,
  PublicOnly,
  DemoAccessPage,
  RegisterPage,
  RequireAccount,
  ScopeSelectPage,
  StudentAccessPage,
  StudentWelcomePage,
  WelcomePage,
} from './pages/Auth';
import { NotFound } from './pages/NotFound';
import { RoutesList } from './pages/RoutesList';
import { RouteCreate } from './pages/RouteCreate/RouteCreate';
import { RouteDetail } from './pages/RouteDetail';
import { routeStopToPlantPin } from './pages/Map/routeOverlay';
import type { RouteStop } from './services/routes';
import { Search } from './pages/Search';
import { SavedPage } from './pages/Saved';
import type { SavedItemTarget } from './services/savedItems';
import { plantItemKey, recordHistoryItem, syncSavedFromBackend } from './services/savedItems';
import { ProfilePage } from './pages/Profile';
import { DownloadsSettings, LanguageSettings, PermissionsSettings, Settings } from './pages/Settings';
import { identifyPlant } from './services/identify';
import {
  commonNameFor,
  findSpeciesIndexByScientificName,
  fichaDesdeDetalleConFuentes,
  fichaDesdeItemLista,
  fichaDesdePlanta,
  getSpeciesDetail,
  getSpeciesList,
} from './services/ficha';
import type { Language } from './types/language';
import type { PlantIdentification, PlantMatch } from './types/identify';
import type { PlantPin } from './types/plant';
import { deleteSpeciesPhoto, getSpeciesPhotos, saveSpeciesPhoto } from './services/speciesPhoto';
import { stopBackgroundMusic } from './pages/Adventure/music';

type IdentificationStatus = 'idle' | 'identifying' | 'completed' | 'error';

/** Ficha abierta por encima del escaneo, del mapa o de una ruta: conserva foto,
 * resultado y especie marcada, y deja viva la pantalla que había debajo. */
interface FichaAbierta {
  species: FichaEspecie;
  identification: IdentificacionFicha | null;
  /** Foto capturada en este escaneo pendiente de guardar con el tick. */
  pendingPhoto?: string | null;
  /** Indica si la ficha se abrió desde una identificación. */
  fromIdentification?: boolean;
  /** «mapa» cuando se abrió tocando un punto del mapa: ya se está en el mapa y
   * no tiene sentido ofrecer «Ver en el mapa». «ruta» cuando se abrió desde una
   * parada de una ruta: al volver se sigue en la ficha de la ruta. */
  origin?: 'mapa' | 'ruta';
  /** Clave de historial de la pantalla desde la que se salió a una zona verde
   * o a un artículo (NM-08): al volver a esa entrada la ficha reaparece. */
  awayKey?: string;
}

const MapPage = lazy(() =>
  import('./pages/Map').then((module) => ({ default: module.MapPage })),
);

const TypographyLab = lazy(() =>
  import('./pages/TypographyLab').then((module) => ({ default: module.TypographyLab })),
);

const ColorLab = lazy(() =>
  import('./pages/ColorLab').then((module) => ({ default: module.ColorLab })),
);

function LabFallback() {
  return (
    <p role="status" className="p-4 text-small text-muted">
      Cargando laboratorio…
    </p>
  );
}

function MapFallback() {
  const { t } = useApp();
  return (
    <div className="flex h-full flex-col bg-app">
      <header className="px-4 pt-5 pb-4">
        <h1 className="font-display text-title leading-tight font-bold">{t('map.title')}</h1>
      </header>
      <p role="status" className="grid flex-1 place-items-center text-small text-muted">
        {t('map.loading')}
      </p>
    </div>
  );
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, encoded] = dataUrl.split(',');
  if (!header || !encoded) throw new Error('La imagen capturada no tiene un formato válido');
  const mimeType = /^data:(.*?);base64$/.exec(header)?.[1] ?? 'image/jpeg';
  const binary = atob(encoded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new Blob([bytes], { type: mimeType });
}

/**
 * PA 2941: la foto que el usuario guardó para la especie manda sobre la del
 * catálogo (y sobre sus créditos), para que la ficha muestre la muestra que
 * se observó. Sin foto propia, la ficha se queda como viene del backend.
 */
/** Pone delante la foto pendiente de esta apertura y las guardadas por el usuario. */
function fotosDeFicha(especie: FichaEspecie, pendingPhoto?: string | null): string[] {
  const guardadas = getSpeciesPhotos(especie).map((photo) => photo.photoUrl);
  return pendingPhoto
    ? [pendingPhoto, ...guardadas.filter((photo) => photo !== pendingPhoto)]
    : guardadas;
}

export default function App() {
  const { lang, setLang, t, mode } = useApp();
  const { user } = useAuth();
  const frameScale = useAppFrameScale();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    if (!location.pathname.startsWith('/aventura/') && location.pathname !== '/escanear') stopBackgroundMusic();
  }, [location.pathname]);
  const [identificationStatus, setIdentificationStatus] = useState<IdentificationStatus>('idle');
  const [identificationResults, setIdentificationResults] = useState<PlantIdentification | null>(null);
  const [identificationError, setIdentificationError] = useState<string | null>(null);
  const [cameraResetToken, setCameraResetToken] = useState(0);
  const [, setSpeciesPhotosRevision] = useState(0);

  const [fichaList, setFichaList] = useState<FichaListState>({ status: 'loading' });

  useEffect(() => {
    void syncSavedFromBackend(user?.id);
  }, [user?.id]);
  const [fichaListAttempt, setFichaListAttempt] = useState(0);
  const [fichaIndex, setFichaIndex] = useState(0);
  const [fichaDetail, setFichaDetail] = useState<FichaDetailState>({ status: 'loading' });
  const [fichaDetailAttempt, setFichaDetailAttempt] = useState(0);
  const [ficha, setFicha] = useState<FichaAbierta | null>(null);

  // Catálogo que alimenta la ficha y su navegación. Se recarga al cambiar idioma.
  useEffect(() => {
    let cancelled = false;
    getSpeciesList(lang)
      .then((items) => {
        if (!cancelled) setFichaList({ status: 'ready', items });
      })
      .catch(() => {
        if (!cancelled) setFichaList({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [lang, fichaListAttempt]);

  const fichaItems = fichaList.status === 'ready' ? fichaList.items : [];
  const index = fichaItems.length > 0 ? Math.min(fichaIndex, fichaItems.length - 1) : 0;
  const fichaItem = fichaItems[index];

  // Detalle de la especie abierta: al entrar en /ficha, al navegar y al cambiar idioma.
  useEffect(() => {
    if (location.pathname !== '/ficha' || !fichaItem) return;
    let cancelled = false;
    getSpeciesDetail(fichaItem.id, lang)
      .then((detail) => fichaDesdeDetalleConFuentes(detail, lang))
      .then((especie) => {
        if (!cancelled) setFichaDetail({ status: 'ready', especie });
      })
      .catch(() => {
        if (!cancelled) setFichaDetail({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [location.pathname, lang, fichaItem, fichaDetailAttempt]);

  const handleSaveLanguage = (next: Language) => {
    setLang(next);
    setFichaList({ status: 'loading' });
    setFichaDetail({ status: 'loading' });
  };

  const cambiarFicha = (nextIndex: number) => {
    setFichaIndex(nextIndex);
    setFichaDetail({ status: 'loading' });
  };

  const retryFichaList = () => {
    setFichaList({ status: 'loading' });
    setFichaListAttempt((intentos) => intentos + 1);
  };

  const retryFichaDetail = () => {
    setFichaDetail({ status: 'loading' });
    setFichaDetailAttempt((intentos) => intentos + 1);
  };

  const handlePhotoCaptured = () => {
    setIdentificationResults(null);
    setIdentificationError(null);
    setIdentificationStatus('idle');
  };

  const registerCapture = async (result: PlantIdentification, photo: string) => {
    const best = result.bestMatch ? result.results[0] : undefined;
    if (!best) return;
    try {
      const capture = await captureSpecies({ scientificName: best.scientificName });
      if (capture.status === 'registrada') recordZoneHere();
      const key = captureKey(capture.speciesId, best.scientificName);
      void saveCapturePhoto(key, photo);
      saveCaptureInfo(key, { commonNames: best.commonNames ?? [], family: best.family ?? null });
      const items = fichaList.status === 'ready' ? fichaList.items : [];
      const speciesIndex = findSpeciesIndexByScientificName(items, best.scientificName);
      const name = speciesIndex === null
        ? best.commonNames?.[0] ?? best.scientificName
        : commonNameFor(items[speciesIndex].names, lang) ?? best.scientificName;
      const state: CaptureResultState = { result: capture, name, photo };
      navigate('/aventura/captura', { state });
    } catch {
      // Si falla el servicio, se conserva el resultado normal de identificación.
    }
  };

  const handleIdentifyPhoto = async (dataUrl: string, cameraMode: CameraMode) => {
    if (cameraMode !== 'planta') return;

    setIdentificationStatus('identifying');
    setIdentificationResults(null);
    setIdentificationError(null);
    try {
      const image = dataUrlToBlob(dataUrl);
      const result = await identifyPlant(image, `captura.${image.type === 'image/png' ? 'png' : 'jpg'}`);
      setIdentificationResults(result);
      setIdentificationStatus('completed');
      if (mode === 'aventura') await registerCapture(result, dataUrl);
    } catch (error) {
      setIdentificationError(error instanceof Error ? error.message : t('camera.error'));
      setIdentificationStatus('error');
    }
  };

  /** Abre la ficha real si la especie está en el catálogo; si no, la de Pl@ntNet.
   * `fotoEnCabecera` fuerza la captura en la cabecera aunque el dispositivo no
   * haya podido guardarla (PA 2941). */
  const handleOpenSpecies = (
    match: PlantMatch,
    photo: string | null,
    pendingPhoto: string | null = null,
    fromIdentification = false,
  ) => {
    const identificacion = { score: match.score };
    const items = fichaList.status === 'ready' ? fichaList.items : null;
    const identifiedIndex = items
      ? findSpeciesIndexByScientificName(items, match.scientificName)
      : null;

    if (items === null || identifiedIndex === null) {
      const identifiedSpecies = fichaDesdeIdentificacion(match, photo, lang);
      recordHistoryItem({
        kind: 'plant',
        itemKey: plantItemKey(identifiedSpecies),
        title: identifiedSpecies.commonName || identifiedSpecies.scientificName,
        subtitle: identifiedSpecies.scientificName,
        imageUrl: photo ?? identifiedSpecies.photoUrl,
        scientificName: identifiedSpecies.scientificName,
        interaction: 'identified',
      }, user?.id);
      setFicha({
        species: identifiedSpecies,
        identification: identificacion,
        pendingPhoto,
        fromIdentification,
      });
      return;
    }

    const item = items[identifiedIndex];
    const listSpecies = fichaDesdeItemLista(item, lang);
    recordHistoryItem({
      kind: 'plant',
      itemKey: plantItemKey(listSpecies),
      title: listSpecies.commonName || listSpecies.scientificName,
      subtitle: listSpecies.scientificName,
      imageUrl: photo ?? listSpecies.photoUrl,
      speciesId: listSpecies.id,
      scientificName: listSpecies.scientificName,
      interaction: 'identified',
    }, user?.id);
    setFicha({
      species: listSpecies,
      identification: identificacion,
      pendingPhoto,
      fromIdentification,
    });
    getSpeciesDetail(item.id, lang)
      .then((detail) => fichaDesdeDetalleConFuentes(detail, lang))
      .then((species) => {
        setFicha((actual) =>
          actual?.species.scientificName === species.scientificName
            ? { ...actual, species }
            : actual,
        );
      })
      .catch(() => {
        // La ficha instantánea ya es válida; el detalle solo añade ubicaciones.
      });
  };

  /**
   * Abre la ficha mostrando primero la foto capturada (sin guardarla todavía)
   * para que el usuario pueda confirmarla con el botón del tick o descartarla
   * al volver atrás.
   */
  const handleSavePhotoToFicha = (match: PlantMatch, photo: string | null) => {
    handleOpenSpecies(match, photo, photo, photo !== null);
  };

  const handleConfirmSavePhoto = () => {
    if (!ficha?.pendingPhoto) return;
    saveSpeciesPhoto(ficha.species, ficha.pendingPhoto);
    setFicha(null);
    setIdentificationResults(null);
    setIdentificationError(null);
    setIdentificationStatus('idle');
    setCameraResetToken((token) => token + 1);
  };

  const handleDeleteSpeciesPhoto = (species: FichaEspecie, photoUrl: string) => {
    if (deleteSpeciesPhoto(species, photoUrl)) {
      setSpeciesPhotosRevision((revision) => revision + 1);
    }
  };

  const handleCloseFicha = () => {
    const wasFromIdentification = ficha?.fromIdentification;
    setFicha(null);
    // CameraIdentificationResult usa la referencia del resultado para invalidar
    // la alternativa marcada al regresar de la ficha.
    if (wasFromIdentification) {
      setIdentificationResults((actual) => actual ? { ...actual, results: [...actual.results] } : actual);
    }
  };

  /** Abre la ficha de una planta como overlay: la pantalla de debajo sigue
   * montada y al volver se conserva (PA 691). `origin` distingue si veníamos
   * del mapa (donde «Ver en el mapa» no aporta nada) o de una ruta. */
  const handleOpenPlant = useCallback((plant: PlantPin, origin: 'mapa' | 'ruta'): boolean => {
    const items = fichaList.status === 'ready' ? fichaList.items : [];
    const matchedIndex =
      plant.speciesId == null
        ? findSpeciesIndexByScientificName(items, plant.scientificName ?? null)
        : null;
    const item =
      plant.speciesId != null
        ? items.find((entry) => entry.id === plant.speciesId)
        : matchedIndex === null
          ? undefined
          : items[matchedIndex];
    // El inventario no enlaza todas sus plantas con el catálogo: si el nombre
    // científico reportado coincide (incluido «x»/«×»), se abre esa ficha.
    const speciesId = item?.id ?? plant.speciesId ?? undefined;
    if (speciesId === undefined) return false;
    const initialSpecies = item ? fichaDesdeItemLista(item, lang) : fichaDesdePlanta(plant);
    recordHistoryItem({
      kind: 'plant',
      itemKey: plantItemKey(initialSpecies),
      title: initialSpecies.commonName || initialSpecies.scientificName,
      subtitle: initialSpecies.scientificName,
      imageUrl: initialSpecies.photoUrl,
      speciesId: initialSpecies.id,
      scientificName: initialSpecies.scientificName,
      interaction: 'visited',
    }, user?.id);
    setFicha({
      species: initialSpecies,
      identification: null,
      origin,
    });
    getSpeciesDetail(speciesId, lang)
      .then((detail) => fichaDesdeDetalleConFuentes(detail, lang))
      .then((species) => {
        setFicha((actual) =>
          actual !== null && actual.species.id === speciesId
            ? { species, identification: actual.identification, origin: actual.origin }
            : actual,
        );
      })
      .catch(() => {
        // La ficha instantánea ya identifica la planta; el detalle solo añade contenido.
      });
    return true;
  }, [fichaList, lang]);

  /** Toca de una planta en el mapa (F03.1): abre su ficha como overlay. */
  const handleOpenPlantFromMap = useCallback(
    (plant: PlantPin): boolean => handleOpenPlant(plant, 'mapa'),
    [handleOpenPlant],
  );

  /** Toca de una parada de una ruta: las de planta abren su ficha (al volver
   * se sigue en la ficha de la ruta). Las de POI todavía no tienen ficha —
   * quedan para la UT de fichas de POI; mientras tanto no hacen nada. */
  const handleOpenRouteStop = useCallback(
    (stop: RouteStop) => {
      if (stop.kind !== 'planta') return;
      handleOpenPlant(routeStopToPlantPin(stop), 'ruta');
    },
    [handleOpenPlant],
  );

  /** «Ver en el mapa» (RF3): al mapa; con especie de catálogo, pidiendo al
   * mapa que centre su ejemplar más cercano (parámetro de un solo uso). */
  const handleViewOnMap = (speciesId?: number, neighborhood?: string) => {
    setFicha(null);
    if (speciesId === undefined) {
      // «Ver el mapa» del inicio: igual que el navbar, centra en el usuario.
      navigate('/mapa', { state: { centerOnUser: Date.now() } });
      return;
    }
    const params = new URLSearchParams({ verEspecie: String(speciesId) });
    if (neighborhood) params.set('barrio', neighborhood);
    // «Ver EN el mapa» de una ficha: centra el ejemplar, no al usuario.
    navigate(`/mapa?${params.toString()}`);
  };

  /** Enlaces de la ficha de planta al contenido de flora y zonas verdes
   * (NM-08, PA 3013). Si la ficha es un overlay se aparta sin cerrarse. */
  const leaveFichaTo = (path: string) => {
    setFicha((actual) => (actual ? { ...actual, awayKey: location.key } : actual));
    navigate(path);
  };
  const handleOpenGreenArea = (groupSlug: string) => leaveFichaTo(`/zona/${groupSlug}`);
  const handleOpenFloraArticle = () => leaveFichaTo('/descubre?tema=flora');

  // La ficha abierta se ve salvo que se haya salido de ella hacia otra pantalla.
  const fichaVisible = ficha !== null && (ficha.awayKey === undefined || ficha.awayKey === location.key);

  return (
    <div className="app-shell">
      <div className="app-frame" style={{ zoom: frameScale }}>
        <div className="flex h-full flex-col" inert={fichaVisible}>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />

            {/* Acceso: INICIO → Personal/Académico → login o registro (o alumno). */}
            <Route element={<FullLayout />}>
              <Route element={<PublicOnly />}>
                <Route path="/bienvenida" element={<WelcomePage />} />
                <Route path="/acceso" element={<ScopeSelectPage />} />
                <Route path="/login/personal" element={<LoginPage scope="personal" />} />
                <Route path="/login/academico" element={<LoginPage scope="academico" />} />
                <Route path="/registro/personal" element={<RegisterPage scope="personal" />} />
                <Route path="/registro/academico" element={<RegisterPage scope="academico" />} />
                <Route path="/demo/personal" element={<DemoAccessPage scope="personal" />} />
                <Route path="/demo/academico" element={<DemoAccessPage scope="academico" />} />
                <Route path="/alumno" element={<StudentAccessPage />} />
              </Route>
              <Route path="/alumno/listo" element={<StudentWelcomePage />} />
              <Route path="/alumno/test" element={<StudentTest />} />
              <Route path="/alumno/resultado" element={<StudentResult />} />
            </Route>

            <Route element={<RequireAccount />}>
            {/* Modo educativo (profesor): panel, clases, resultados y test final. */}
            <Route element={<TeacherLayout />}>
              <Route path="/profesor" element={<TeacherDashboard />} />
              <Route path="/profesor/resultados" element={<ClassPicker tab="resultados" />} />
              <Route path="/profesor/tests" element={<ClassPicker tab="test" />} />
              <Route path="/profesor/clases/nueva" element={<CreateClass />} />
              <Route path="/profesor/clases/:code" element={<ClassLayout />}>
                <Route index element={<Navigate to="resultados" replace />} />
                <Route path="resultados" element={<ClassResults />} />
                <Route path="alumnos" element={<ClassStudents />} />
                <Route path="test" element={<ClassTest />} />
                <Route path="test/pregunta" element={<OwnQuestion />} />
              </Route>
            </Route>
            <Route element={<TabLayout />}>
              <Route path="/inicio" element={<Home />} />
              <Route path="/ajustes" element={<Settings language={lang} onBack={() => navigate(mode === 'educativo' ? '/profesor' : '/inicio')} />} />
              <Route
                path="/escanear"
                element={
                  <CameraScreen
                    onClose={() => (location.key !== 'default' ? navigate(-1) : navigate('/inicio'))}
                    onPhotoCaptured={handlePhotoCaptured}
                    onIdentifyPhoto={handleIdentifyPhoto}
                    onOpenSpecies={handleOpenSpecies}
                    onSavePhotoToFicha={handleSavePhotoToFicha}
                    resetCaptureToken={cameraResetToken}
                    identificationStatus={identificationStatus}
                    identificationResults={identificationResults}
                    identificationError={identificationError}
                  />
                }
              />
              <Route
                path="/mapa"
                element={
                  <Suspense fallback={<MapFallback />}>
                    <MapPage onOpenPlant={handleOpenPlantFromMap} />
                  </Suspense>
                }
              />
              <Route path="/rutas" element={<RoutesList />} />
              <Route path="/rutas/nueva" element={<RouteCreate />} />
              <Route path="/floracion" element={<FloweringPlants onSelectSpecies={(item) => {
                const selected = fichaDesdeItemLista(item, lang);
                recordHistoryItem({
                  kind: 'plant',
                  itemKey: plantItemKey(selected),
                  title: selected.commonName || selected.scientificName,
                  subtitle: selected.scientificName,
                  imageUrl: selected.photoUrl,
                  speciesId: selected.id,
                  scientificName: selected.scientificName,
                  interaction: 'searched',
                }, user?.id);
                setFicha({ species: selected, identification: null });
                getSpeciesDetail(item.id, lang)
                  .then((detail) => fichaDesdeDetalleConFuentes(detail, lang))
                  .then((species) => setFicha((actual) => actual?.species.id === item.id
                    ? { ...actual, species }
                    : actual))
                  .catch(() => undefined);
              }} />} />
              <Route path="/rutas/:id" element={<RouteDetail onOpenStop={handleOpenRouteStop} />} />
              <Route path="/catalogo" element={<Search onSelectSpecies={(item) => {
                const selected = fichaDesdeItemLista(item, lang);
                recordHistoryItem({
                  kind: 'plant',
                  itemKey: plantItemKey(selected),
                  title: selected.commonName || selected.scientificName,
                  subtitle: selected.scientificName,
                  imageUrl: selected.photoUrl,
                  speciesId: selected.id,
                  scientificName: selected.scientificName,
                  interaction: 'searched',
                }, user?.id);
                setFicha({ species: selected, identification: null });
                getSpeciesDetail(item.id, lang)
                  .then((detail) => fichaDesdeDetalleConFuentes(detail, lang))
                  .then((species) => setFicha((actual) => actual?.species.id === item.id ? { ...actual, species } : actual))
                  .catch(() => undefined);
              }} />} />
              <Route
                path="/guardados"
                element={
                  <SavedPage
                    onOpenPlantItem={(savedItem: SavedItemTarget) => {
                      const items = fichaList.status === 'ready' ? fichaList.items : [];
                      const matched = savedItem.speciesId !== undefined
                        ? items.find((entry) => entry.id === savedItem.speciesId)
                        : undefined;
                      const initialSpecies: FichaEspecie = matched
                        ? fichaDesdeItemLista(matched, lang)
                        : {
                            id: savedItem.speciesId,
                            commonName: savedItem.title,
                            scientificName: savedItem.scientificName ?? savedItem.title,
                            photoUrl: savedItem.imageUrl,
                          };
                      setFicha({ species: initialSpecies, identification: null });
                      if (savedItem.speciesId !== undefined) {
                        const targetId = savedItem.speciesId;
                        getSpeciesDetail(targetId, lang)
                          .then((detail) => fichaDesdeDetalleConFuentes(detail, lang))
                          .then((species) => setFicha((actual) => actual?.species.id === targetId ? { ...actual, species } : actual))
                          .catch(() => undefined);
                      }
                    }}
                  />
                }
              />
              <Route path="/buscar" element={<Navigate to="/catalogo" replace />} />
              <Route path="/aventura/juego" element={<AdventureHome />} />
              <Route path="/aventura/misiones" element={<AdventureMissions />} />
              <Route path="/aventura/logros" element={<AdventureAchievements />} />
              <Route path="/aventura/coleccion" element={<AdventureCatalog onSelectUnlisted={({ scientificName, commonNames, family }, photo) => {
                const match = { score: 0, scientificName, commonNames, family, author: null, genus: null, gbifId: null };
                setFicha({ species: fichaDesdeIdentificacion(match, photo, lang), identification: null });
              }} onSelectSpecies={(item) => {
                setFicha({ species: fichaDesdeItemLista(item, lang), identification: null });
                getSpeciesDetail(item.id, lang)
                  .then((detail) => fichaDesdeDetalleConFuentes(detail, lang))
                  .then((species) => setFicha((actual) => actual?.species.id === item.id ? { ...actual, species } : actual))
                  .catch(() => undefined);
              }} />} />
              <Route path="/aventura/rutas" element={<AdventureRoutes />} />
              <Route path="/aventura/captura" element={<CaptureResultPage />} />
              <Route path="/aventura/caza" element={<SeedHunt />} />
            </Route>

            <Route element={<FullLayout />}>
              <Route path="/perfil" element={<ProfilePage />} />
              <Route path="/modo" element={<ModeSelect />} />
              <Route path="/aventura" element={<AdventureIntro />} />
              <Route path="/aventura/datos" element={<AdventureData />} />
              <Route
                path="/ajustes/idioma"
                element={
                  <LanguageSettings
                    language={lang}
                    onBack={() => navigate('/ajustes')}
                    onSave={handleSaveLanguage}
                  />
                }
              />
              <Route
                path="/ajustes/descargas"
                element={<DownloadsSettings onBack={() => navigate('/ajustes')} />}
              />
              <Route
                path="/ajustes/permisos"
                element={<PermissionsSettings onBack={() => navigate('/ajustes')} />}
              />
              <Route
                path="/ficha"
                element={
                  <FichaRoute
                    list={fichaList}
                    index={index}
                    detail={fichaDetail}
                    photos={fichaDetail.status === 'ready' ? fotosDeFicha(fichaDetail.especie) : []}
                    userPhotos={fichaDetail.status === 'ready' ? getSpeciesPhotos(fichaDetail.especie).map((photo) => photo.photoUrl) : []}
                    onDeletePhoto={(photoUrl) => {
                      if (fichaDetail.status === 'ready') handleDeleteSpeciesPhoto(fichaDetail.especie, photoUrl);
                    }}
                    onBack={() => navigate('/inicio')}
                    onRetryList={retryFichaList}
                    onRetryDetail={retryFichaDetail}
                    onPrevious={index > 0 ? () => cambiarFicha(index - 1) : undefined}
                    onNext={index < fichaItems.length - 1 ? () => cambiarFicha(index + 1) : undefined}
                    onViewOnMap={handleViewOnMap}
                    onViewNeighborhoodOnMap={handleViewOnMap}
                    onOpenGreenArea={handleOpenGreenArea}
                    onOpenFloraArticle={handleOpenFloraArticle}
                  />
                }
              />
              <Route path="/descubre" element={<Discover />} />
              <Route path="/descubre/:slug" element={<ArticlePage />} />
              <Route path="/zona/:grupo" element={<GreenAreaPage />} />
              <Route path="/componentes" element={<Components />} />
              <Route
                path="/tipografia"
                element={
                  <Suspense fallback={<LabFallback />}>
                    <TypographyLab />
                  </Suspense>
                }
              />
              <Route
                path="/color"
                element={
                  <Suspense fallback={<LabFallback />}>
                    <ColorLab />
                  </Suspense>
                }
              />
              <Route path="*" element={<NotFound />} />
            </Route>
            </Route>
          </Routes>
        </div>

        {/* Por encima de los panes de Leaflet (marcadores 600, popups 700,
            controles 1000): con un z-index menor el mapa tapa la ficha. */}
        {ficha !== null && fichaVisible && (
          <div className="ficha-expand-in absolute inset-0 z-[1200] overflow-y-auto overscroll-contain bg-surface-2">
      <FichaPlantaPage
              species={ficha.species}
              photos={fotosDeFicha(ficha.species, ficha.pendingPhoto)}
              userPhotos={getSpeciesPhotos(ficha.species).map((photo) => photo.photoUrl)}
              pendingPhoto={ficha.pendingPhoto}
              onDeletePhoto={(photoUrl) => handleDeleteSpeciesPhoto(ficha.species, photoUrl)}
              identification={ficha.identification}
              onBack={handleCloseFicha}
              onSavePhoto={ficha.pendingPhoto ? handleConfirmSavePhoto : undefined}
              onViewOnMap={ficha.origin === 'mapa' ? undefined : handleViewOnMap}
              onViewNeighborhoodOnMap={handleViewOnMap}
              onOpenGreenArea={handleOpenGreenArea}
              onOpenFloraArticle={handleOpenFloraArticle}
            />
          </div>
        )}

      </div>
    </div>
  );
}
