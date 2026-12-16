import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Flower2,
  Heart,
  Landmark,
  Lightbulb,
  MapPin,
  ScanSearch,
  Search,
  Trees,
  Trash2,
  X,
} from 'lucide-react';
import { NatureMapsMark } from '../../components/ui/NatureMapsMark';
import { useApp } from '../../context/useApp';
import { useSavedItems } from '../../hooks/useSavedItems';
import { useLocationPermission } from '../../components/Location';
import { plantItemKey } from '../../services/savedItems';
import { formatDistance } from '../../i18n/format';
import { IDENTIFICATION_NOTICE } from './constants';
import type { FichaEspecie, FichaFuente, IdentificacionFicha } from './types';

export interface FichaPlantaPageProps {
  /**
   * Especie que pinta la ficha: del catálogo del backend (la carga App, UT
   * F06) o construida desde una identificación de Pl@ntNet. Siempre
   * obligatoria: la página es presentacional y no tiene datos de ejemplo.
   */
  species: FichaEspecie;
  /** Fotos guardadas en este dispositivo, ordenadas de más reciente a más antigua. */
  photos?: string[];
  /** Fotos guardadas por el usuario, excluida la imagen del catálogo. */
  userPhotos?: string[];
  /** Captura de identificación pendiente de confirmar con el tick. */
  pendingPhoto?: string | null;
  /** Borra una foto propia de la especie. */
  onDeletePhoto?: (photoUrl: string) => void;
  /**
   * Presente cuando la ficha se abre desde una identificación: añade el chip
   * con la confianza para poder comprobar que es la especie identificada.
   */
  identification?: IdentificacionFicha | null;
  /** Posición (0-based) de la especie en el catálogo. */
  position?: number;
  /**
   * Número total de especies del catálogo. Si no se pasa (ficha abierta desde
   * el escaneo, sin navegación), la fila Anterior/Siguiente no se pinta.
   */
  total?: number;
  /** Callback al pulsar el botón de volver. */
  onBack?: () => void;
  /** Callback al pulsar "Ver en el mapa": recibe el id de especie del catálogo
   * (ausente en fichas de solo identificación, sin instancias que buscar). */
  onViewOnMap?: (speciesId?: number, neighborhood?: string) => void;
  /** Abre el mapa filtrado al barrio pulsado, también desde una ficha abierta en el mapa. */
  onViewNeighborhoodOnMap?: (speciesId: number, neighborhood: string) => void;
  /** Callback al marcar o desmarcar la especie como favorita. */
  onToggleFavorite?: () => void;
  /** Callback al pulsar "Anterior": ausente cuando no hay especie previa. */
  onPrevious?: () => void;
  /** Callback al pulsar "Siguiente": ausente cuando no hay especie siguiente. */
  onNext?: () => void;
  /** Abre la ficha de una zona verde donde está la especie (NM-08, PA 3013).
   * Sin él no se pinta la sección «Zonas verdes donde encontrarla». */
  onOpenGreenArea?: (groupSlug: string) => void;
  /** Abre la sección editorial de flora (NM-08). Sin él no se pinta el acceso. */
  onOpenFloraArticle?: () => void;
  /** Callback para confirmar y guardar la foto capturada en esta ficha. */
  onSavePhoto?: () => void;
}

function metersBetween(latitudeA: number, longitudeA: number, latitudeB: number, longitudeB: number) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(latitudeB - latitudeA);
  const longitudeDelta = radians(longitudeB - longitudeA);
  const value = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(latitudeA)) * Math.cos(radians(latitudeB)) * Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

interface SourceCardProps {
  source: FichaFuente;
}

function SourceCard({ source }: SourceCardProps) {
  const Icon = source.icon === 'landmark' ? Landmark : Search;
  const [logoError, setLogoError] = useState(false);

  return (
    <li className="rounded-[20px] bg-surface p-4 shadow-catalog-card ring-1 ring-black/[0.04]">
      <div className="flex gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-catalog-soft text-catalog-dark">
          {source.logoUrl && !logoError ? (
            <img
              src={source.logoUrl}
              alt=""
              aria-hidden="true"
              onError={() => setLogoError(true)}
              className="h-6 w-6 object-contain"
            />
          ) : (
            <Icon size={17} aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-body font-semibold text-ink">{source.name}</p>
          {source.description && (
            <p className="mt-0.5 text-small break-words text-muted">{source.description}</p>
          )}
          {source.url && (
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-small font-medium break-all text-catalog-dark underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
            >
              {source.url}
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * Ficha de planta (RF3): foto, nombre común y científico, familia,
 * descripción, dato de interés, fuentes y acceso al mapa.
 *
 * Presentacional: recibe la especie por props —del catálogo del backend o
 * construida desde una identificación (PA 1250 y PA 692)— y muestra un aviso
 * cuando falta información. La fila Anterior/Siguiente solo se pinta cuando
 * App pasa el total del catálogo.
 */
export function FichaPlantaPage({
  species,
  photos = [],
  userPhotos = [],
  pendingPhoto = null,
  identification = null,
  position,
  total,
  onBack,
  onViewOnMap,
  onViewNeighborhoodOnMap,
  onToggleFavorite,
  onPrevious,
  onNext,
  onOpenGreenArea,
  onOpenFloraArticle,
  onSavePhoto,
  onDeletePhoto,
}: FichaPlantaPageProps) {
  const { t, lang } = useApp();
  const { isFavorite: isSavedFavorite, toggleFavorite } = useSavedItems();
  const { status: locationStatus, position: userPosition, allow, deny, retry } = useLocationPermission();
  const favoriteKey = plantItemKey(species);
  const isFavorite = isSavedFavorite('plant', favoriteKey);
  const [locationsOpen, setLocationsOpen] = useState(false);
  const [greenAreasOpen, setGreenAreasOpen] = useState(false);
  const [photoExpanded, setPhotoExpanded] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const galleryPhotos = [
    ...photos,
    ...(species.photoUrl && !photos.includes(species.photoUrl) ? [species.photoUrl] : []),
  ];
  const activePhoto = galleryPhotos[Math.min(photoIndex, galleryPhotos.length - 1)];
  useEffect(() => {
    setPhotoIndex(0);
    setLocationsOpen(false);
    setGreenAreasOpen(false);
    setPhotoExpanded(false);
  }, [species.scientificName]);
  useEffect(() => {
    if (!photoExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPhotoExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [photoExpanded]);
  const handleDownloadPhoto = async () => {
    if (!activePhoto) return;
    const filename = `${species.scientificName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
    if (activePhoto.startsWith('data:') || activePhoto.startsWith('blob:')) {
      const link = document.createElement('a');
      link.href = activePhoto;
      link.download = filename;
      link.click();
      return;
    }
    try {
      const response = await fetch(activePhoto);
      if (!response.ok) throw new Error('fetch failed');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(activePhoto, '_blank', 'noopener,noreferrer');
    }
  };
  const movePhoto = (direction: -1 | 1) => setPhotoIndex((index) =>
    Math.max(0, Math.min(galleryPhotos.length - 1, index + direction)),
  );
  const handleDeleteActivePhoto = () => {
    if (!activePhoto || activePhoto === pendingPhoto || !userPhotos.includes(activePhoto) || !onDeletePhoto) return;
    onDeletePhoto(activePhoto);
    if (photoIndex >= galleryPhotos.length - 1) setPhotoIndex(Math.max(0, photoIndex - 1));
  };

  const locationsByName = new Map<string, { name: string; distance: number }>();
  for (const location of species.locations ?? []) {
    const distance = userPosition && location.latitude !== undefined && location.longitude !== undefined
      ? metersBetween(userPosition.latitude, userPosition.longitude, location.latitude, location.longitude)
      : Number.POSITIVE_INFINITY;
    const current = locationsByName.get(location.name);
    if (!current || distance < current.distance) locationsByName.set(location.name, { name: location.name, distance });
  }
  const locations = [...locationsByName.values()].sort((a, b) =>
    a.distance - b.distance || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
  const sources = species.sources ?? [];
  const greenAreas = species.greenAreas ?? [];
  const observedMonths = [...new Set((species.floweringPeriods ?? [])
    .filter((period) => /val[eè]ncia|valencia/i.test(period.region))
    .flatMap((period) => {
      const months: number[] = [];
      let month = period.startMonth;
      for (let count = 0; count < 12; count += 1) {
        months.push(month);
        if (month === period.endMonth) break;
        month = month % 12 + 1;
      }
      return months;
    }))].sort((a, b) => a - b);
  const monthNames = new Intl.DateTimeFormat(lang === 'va' ? 'ca-ES' : lang === 'en' ? 'en-GB' : 'es-ES', { month: 'long', timeZone: 'UTC' });
  const observedMonthLabels = observedMonths.map((month) =>
    monthNames.format(new Date(Date.UTC(2020, month - 1, 1))),
  );
  const hasContinuousFloweringRange = observedMonths.length > 1
    && observedMonths.every((month, index) => index === 0 || month === observedMonths[index - 1] + 1);
  const floweringLabel = hasContinuousFloweringRange
    ? t('ficha.floweringRange', { start: observedMonthLabels[0], end: observedMonthLabels[observedMonthLabels.length - 1] })
    : `${t('ficha.flowering')}: ${observedMonthLabels.join(', ')}`;
  const isObservedFloweringNow = observedMonths.includes(new Date().getMonth() + 1);

  const handleToggleFavorite = () => {
    toggleFavorite({
      kind: 'plant',
      itemKey: favoriteKey,
      title: species.commonName || species.scientificName,
      subtitle: species.scientificName,
      imageUrl: species.photoUrl ?? photos[0],
      speciesId: species.id,
      scientificName: species.scientificName,
    });
    onToggleFavorite?.();
  };

  const handleViewOnMap = () => {
    onViewOnMap?.(species.id);
  };

  const handleViewNeighborhoodOnMap = (neighborhood: string) => {
    if (species.id !== undefined) onViewNeighborhoodOnMap?.(species.id, neighborhood);
  };

  return (
    <article className={`relative flex w-full touch-pan-y flex-col bg-surface ${photoExpanded ? 'h-full overflow-hidden' : 'min-h-full'}`}>
      <div
        className="relative h-72 w-full overflow-hidden bg-catalog-soft/60 sm:h-80"
        onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
        onTouchEnd={(event) => {
          const start = touchStartX.current;
          const end = event.changedTouches[0]?.clientX;
          if (start !== null && end !== undefined && Math.abs(end - start) > 40) movePhoto(end < start ? 1 : -1);
          touchStartX.current = null;
        }}
      >
        {activePhoto ? (
          <>
            <button
              type="button"
              onClick={() => setPhotoExpanded(true)}
              aria-label={t('ficha.photoExpand')}
              className="block h-full w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-catalog-teal"
            >
              <img
                src={activePhoto}
                alt={species.photoAlt ?? t('ficha.photoAlt', { name: species.commonName })}
                className="h-full w-full object-cover"
              />
            </button>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-[linear-gradient(180deg,transparent_0%,color-mix(in_oklch,var(--color-surface)_45%,transparent)_45%,color-mix(in_oklch,var(--color-surface)_88%,transparent)_78%,var(--color-surface)_100%)]"
            />
          </>
        ) : (
          // RNF5: la ficha se muestra igual aunque no haya foto, con un hueco
          // claro en lugar de una cabecera vacía.
          <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 text-catalog-dark/75">
            <NatureMapsMark size={56} className="text-catalog-teal/70" />
            <span className="text-small font-medium text-muted">{t('ficha.noPhoto')}</span>
          </div>
        )}
        {galleryPhotos.length > 1 && (
          <div className="absolute inset-x-3 bottom-6 z-10 flex items-center justify-between">
            <button type="button" onClick={() => movePhoto(-1)} disabled={photoIndex === 0} aria-label={t('ficha.photoPrevious')} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/95 text-catalog-dark shadow-raised disabled:opacity-40"><ChevronLeft size={20} /></button>
            <span className="rounded-full bg-surface/95 px-3 py-1 text-caption tabular-nums text-ink shadow-raised">{photoIndex + 1} / {galleryPhotos.length}</span>
            <button type="button" onClick={() => movePhoto(1)} disabled={photoIndex >= galleryPhotos.length - 1} aria-label={t('ficha.photoNext')} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/95 text-catalog-dark shadow-raised disabled:opacity-40"><ChevronRight size={20} /></button>
          </div>
        )}
        {species.photoCredit && activePhoto === species.photoUrl && (
          <p className="absolute right-3 bottom-3 z-10 max-w-[calc(100%-24px)] truncate rounded-full bg-black/45 px-2.5 py-0.5 text-caption text-white/95">
            {t('ficha.photoCredit', { credit: species.photoCredit })}
          </p>
        )}

        <header className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pb-4 pt-[max(24px,calc(env(safe-area-inset-top)+var(--app-top-inset)))]">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('common.back')}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/95 text-catalog-dark shadow-raised transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleToggleFavorite}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? t('ficha.favoriteRemove') : t('ficha.favoriteAdd')}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/95 text-catalog-dark shadow-raised transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
          >
            <Heart
              size={20}
              fill={isFavorite ? 'currentColor' : 'none'}
              className={isFavorite ? 'text-danger' : 'text-catalog-dark'}
              aria-hidden="true"
            />
          </button>
        </header>
      </div>

      <section className="relative z-10 flex-1 bg-surface px-4 pt-2 pb-6">
        <h1 className="font-display break-words text-title text-balance text-ink">
          {species.scientificName}
        </h1>
        <p className="mt-1 break-words text-small text-muted">
          <span>{species.commonName}</span>
          {/* RNF5: la familia falta se dice, no se calla — la línea del
              subtítulo es siempre la misma para que la ficha no "salte". */}
          {species.family ? (
            <>
              {' · '}
              <span>{t('ficha.family')} {species.family}</span>
            </>
          ) : (
            <>
              {' · '}
              <span>{t('ficha.noFamily')}</span>
            </>
          )}
        </p>

        {/* RNF5: la fila de chips siempre está — la floración que falta se
            dice, no se calla (el resto de chips siguen siendo opcionales). */}
        <ul className="mt-4 flex flex-wrap gap-2">
          {identification && (
            <li>
              <button
                type="button"
                onClick={onBack}
                disabled={onBack === undefined}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-catalog-dark px-3.5 py-1.5 text-caption font-semibold text-on-accent shadow-catalog-card transition-all enabled:hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2 disabled:cursor-default"
              >
                <ScanSearch size={14} aria-hidden="true" />
                {t('ficha.confidence', { score: Math.round(identification.score * 100) })}
              </button>
            </li>
          )}
          {observedMonthLabels.length > 0 ? (
            <li className={`inline-flex items-center gap-1.5 rounded-full border border-bloom/50 px-3.5 py-1.5 text-caption font-semibold ${isObservedFloweringNow ? 'bg-bloom text-white' : 'bg-bloom/12 text-ink-2'}`}>
              <Flower2 size={14} className={`shrink-0 ${isObservedFloweringNow ? 'text-white' : 'text-bloom-strong'}`} aria-hidden="true" />
              {isObservedFloweringNow
                ? t('ficha.inFlowering')
                : floweringLabel}
            </li>
          ) : species.flowering ? (
            <li className="inline-flex items-center gap-1.5 rounded-full bg-warm/15 px-3.5 py-1.5 text-caption font-semibold text-warm-strong">
              <Flower2 size={14} aria-hidden="true" />
              {t('ficha.flowering')}: {species.flowering}
            </li>
          ) : (
            // RNF5: la floración que falta se dice, no se calla.
            <li className="inline-flex items-center gap-1.5 rounded-full bg-catalog-soft/75 px-3.5 py-1.5 text-caption font-medium text-muted">
              <Flower2 size={14} aria-hidden="true" />
              {t('ficha.noFlowering')}
            </li>
          )}
        </ul>
        <h2 className="font-display mt-6 text-heading text-ink">{t('ficha.description')}</h2>
        {species.description ? (
          <p className="font-body mt-2 break-words whitespace-pre-line text-body text-ink-2 text-pretty">{species.description}</p>
        ) : (
          // RNF5: la descripción que falta se dice, no se calla.
          <p className="font-body mt-2 rounded-[18px] bg-catalog-soft/45 px-4 py-3 text-small text-muted" role="note">
            {t('ficha.noDescription')}
          </p>
        )}

        {species.curiosity ? (
          <div className="mt-4 rounded-[20px] bg-warm/10 p-4 ring-1 ring-warm/25">
            <p className="flex gap-3 text-body text-ink-2">
              <Lightbulb size={20} className="mt-0.5 shrink-0 text-warm-strong" aria-hidden="true" />
              <span className="font-body whitespace-pre-line">
                <strong className="font-semibold text-ink">{t('ficha.curiosity')}:</strong>{' '}
                {species.curiosity.text}
              </span>
            </p>
          </div>
        ) : (
          // RNF5: el dato curioso que falta se dice, no se calla.
          <div className="mt-4 rounded-[20px] border border-dashed border-catalog-line bg-catalog-soft/35 p-4" role="note">
            <p className="flex gap-3 text-small text-muted">
              <Lightbulb size={18} className="mt-0.5 shrink-0 text-catalog-dark/60" aria-hidden="true" />
              {t('ficha.noCuriosity')}
            </p>
          </div>
        )}

        <div className="mt-4 flex gap-3.5 rounded-[20px] bg-catalog-soft/55 p-4 ring-1 ring-catalog-line/50">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-catalog-dark shadow-catalog-card">
            <ScanSearch size={18} aria-hidden="true" />
          </span>
          <p className="text-small text-muted">
            {t('ficha.notice')}{' '}
            <a
              href={IDENTIFICATION_NOTICE.url}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-catalog-dark underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
            >
              {IDENTIFICATION_NOTICE.url}
            </a>
          </p>
        </div>

        {locations.length > 0 && (
          <section className="mt-5" aria-label={t('ficha.specimenLocations')}>
            <div className="rounded-[20px] bg-surface shadow-catalog-card ring-1 ring-black/[0.04]">
              <button
                type="button"
                onClick={() => setLocationsOpen((open) => !open)}
                aria-expanded={locationsOpen}
                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-[20px] px-4 py-3 text-left transition-colors hover:bg-catalog-soft/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-catalog-soft text-catalog-dark">
                    <MapPin size={16} aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-heading text-ink">{t('ficha.specimenLocations')}</h2>
                  {(species.locationTotal ?? 0) > 0 && (
                    <span className="inline-flex min-h-6 items-center justify-center rounded-full bg-catalog-soft px-2.5 text-caption font-bold tabular-nums text-catalog-dark">
                      {t(species.locationTotal === 1 ? 'ficha.specimen' : 'ficha.specimens', { count: species.locationTotal ?? 0 })}
                    </span>
                  )}
                </span>
                <ChevronDown
                  size={18}
                  className={`shrink-0 text-catalog-dark transition-transform duration-200 ${locationsOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {locationsOpen && (
                <div className="border-t border-line px-4 pt-3 pb-4">
                  {locationStatus === 'prompt' && (
                    <div className="mb-3 rounded-[16px] bg-catalog-soft/55 p-3">
                      <p className="text-small text-muted">{t('ficha.locationDistancePrompt')}</p>
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={allow} className="min-h-11 rounded-full bg-catalog-dark px-4 text-small font-semibold text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal">{t('location.allowButton')}</button>
                        <button type="button" onClick={deny} className="min-h-11 rounded-full px-4 text-small font-semibold text-muted hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal">{t('location.denyButton')}</button>
                      </div>
                    </div>
                  )}
                  {locationStatus === 'denied' && (
                    <button type="button" onClick={retry} className="mb-3 text-small font-medium text-catalog-dark underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal">{t('ficha.locationDistanceRetry')}</button>
                  )}
                  <ul className="flex flex-wrap gap-2">
                    {locations.map((location) => (
                      <li key={location.name}>
                        <button
                          type="button"
                          onClick={() => handleViewNeighborhoodOnMap(location.name)}
                          disabled={!onViewNeighborhoodOnMap}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-catalog-soft px-3.5 py-2 text-small font-medium text-catalog-dark transition-colors hover:bg-catalog-line/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal disabled:cursor-default"
                        >
                          <MapPin size={14} aria-hidden="true" />{location.name}
                          {Number.isFinite(location.distance) && <span className="text-caption tabular-nums text-muted">· {formatDistance(location.distance, lang)}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Enlace cruzado con el contenido de flora y zonas verdes (NM-08,
            PA 3013): los parques donde está la especie y el artículo de flora.
            Solo con callback: quien pinta la ficha decide cómo se navega. */}
        {onOpenGreenArea !== undefined && greenAreas.length > 0 && (
          <section aria-labelledby="ficha-green-areas" className="mt-3">
            <div className="rounded-[20px] bg-surface shadow-catalog-card ring-1 ring-black/[0.04]">
              <button
                type="button"
                onClick={() => setGreenAreasOpen((open) => !open)}
                aria-expanded={greenAreasOpen}
                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-[20px] px-4 py-3 text-left transition-colors hover:bg-catalog-soft/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-catalog-soft text-catalog-dark">
                    <Trees size={16} aria-hidden="true" />
                  </span>
                  <h2 id="ficha-green-areas" className="font-display truncate text-heading text-ink">{t('ficha.greenAreas')}</h2>
                  <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-catalog-soft px-2 text-caption font-bold tabular-nums text-catalog-dark">
                    {greenAreas.length}
                  </span>
                </span>
                <ChevronDown
                  size={18}
                  className={`shrink-0 text-catalog-dark transition-transform duration-200 ${greenAreasOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {greenAreasOpen && (
                <ul className="space-y-2 border-t border-line px-4 pt-3 pb-4">
                  {greenAreas.map((area) => (
                    <li key={area.groupSlug}>
                      <button
                        type="button"
                        onClick={() => onOpenGreenArea(area.groupSlug)}
                        className="flex min-h-12 w-full items-center gap-3 rounded-[16px] bg-catalog-soft/55 p-3 text-left transition-colors hover:bg-catalog-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                      >
                        <Trees size={18} className="shrink-0 text-catalog-dark" aria-hidden="true" />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="text-body font-semibold text-ink">{area.name}</span>
                          <span className="text-small text-muted">
                            {t(area.plants === 1 ? 'ficha.greenAreaPlant' : 'ficha.greenAreaPlants', { count: area.plants })}
                          </span>
                        </span>
                        <ChevronRight size={16} className="shrink-0 text-catalog-dark/60" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
        {onOpenFloraArticle !== undefined && species.id !== undefined && (
          <button
            type="button"
            onClick={onOpenFloraArticle}
            className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-[20px] bg-surface p-3.5 text-left shadow-catalog-card ring-1 ring-black/[0.04] transition-colors hover:bg-catalog-soft/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-catalog-soft text-catalog-dark">
              <BookOpen size={18} aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-body font-semibold text-ink">{t('ficha.floraArticle')}</span>
              <span className="text-small text-muted">{t('ficha.floraArticleDesc')}</span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-catalog-dark/60" aria-hidden="true" />
          </button>
        )}

        <div className="mt-6 flex items-center gap-2">
          <h2 className="font-display text-heading text-ink">{t('ficha.sources')}</h2>
          {sources.length > 0 && (
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-catalog-dark px-2 text-caption font-bold tabular-nums text-on-accent">
              {sources.length}
            </span>
          )}
        </div>
        {sources.length > 0 ? (
          <ul className="mt-3 space-y-2.5">
            {sources.map((source) => (
              <SourceCard key={source.name} source={source} />
            ))}
          </ul>
        ) : (
          // RNF5: las fuentes que faltan se dicen, no se callan.
          <p className="font-body mt-3 rounded-[20px] border border-dashed border-catalog-line bg-catalog-soft/35 p-4 text-small text-muted" role="note">
            {t('ficha.noSources')}
          </p>
        )}

        {/* Navegación entre las especies del catálogo (Anterior/Siguiente):
            solo tiene sentido cuando la ficha viene del catálogo, no del escaneo. */}
        {total !== undefined && (
          <div className="mt-6 flex items-center justify-between gap-2" aria-label={t('ficha.nav')}>
            <button
              type="button"
              onClick={onPrevious}
              disabled={!onPrevious}
              aria-label={t('ficha.previousAria')}
              className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface px-4 text-small font-semibold text-catalog-dark shadow-catalog-card ring-1 ring-black/[0.04] transition-colors hover:bg-catalog-soft/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} aria-hidden="true" />
              {t('ficha.previous')}
            </button>
            <span className="text-caption tabular-nums text-muted">{(position ?? 0) + 1} / {total}</span>
            <button
              type="button"
              onClick={onNext}
              disabled={!onNext}
              aria-label={t('ficha.nextAria')}
              className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface px-4 text-small font-semibold text-catalog-dark shadow-catalog-card ring-1 ring-black/[0.04] transition-colors hover:bg-catalog-soft/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('ficha.next')}
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      {/* El botón va al final de la ficha, no fijo: así nunca tapa el contenido
          (la última fuente, la descripción…). El relleno inferior de la tarjeta
          lo deja por encima de la barra de navegación al final del scroll.
          Solo con especie de catálogo y callback: una ficha de solo
          identificación no tiene ejemplares que buscar y, si ya se abrió desde
          el mapa, no tiene sentido volver a él. */}
      {species.id !== undefined && onViewOnMap !== undefined && (
        <div className="mt-auto border-t border-line bg-surface px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
          <button
            type="button"
            onClick={handleViewOnMap}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-catalog-dark px-5 py-3 text-body font-semibold text-on-accent shadow-catalog-card transition-all hover:brightness-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
          >
            <MapPin size={18} aria-hidden="true" />
            {t('ficha.viewOnMap')}
          </button>
        </div>
      )}
      {onSavePhoto && (
        <div className="pointer-events-none sticky bottom-5 z-30 flex justify-center pb-[env(safe-area-inset-bottom,0px)]">
          <button
            type="button"
            onClick={onSavePhoto}
            aria-label={t('ficha.savePhoto')}
            className="pointer-events-auto flex size-14 items-center justify-center rounded-full bg-catalog-dark/75 text-white shadow-float ring-1 ring-white/25 transition-all hover:bg-catalog-dark/90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
          >
            <Check size={24} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
      )}
      {photoExpanded && activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={species.photoAlt ?? t('ficha.photoAlt', { name: species.commonName })}
          className="absolute inset-0 z-50 flex flex-col bg-catalog-night/85 text-white"
        >
          <div className="flex h-full flex-col">
            <header className="flex items-center justify-between px-4 pt-[max(20px,calc(env(safe-area-inset-top)+var(--app-top-inset)))] pb-3">
              <button
                type="button"
                onClick={() => setPhotoExpanded(false)}
                aria-label={t('ficha.photoClose')}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
              >
                <X size={20} aria-hidden="true" />
              </button>
              {galleryPhotos.length > 1 && (
                <span className="rounded-full bg-white/12 px-3 py-1 text-caption tabular-nums text-white">
                  {photoIndex + 1} / {galleryPhotos.length}
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleDownloadPhoto()}
                aria-label={t('ficha.photoDownload')}
                className="flex h-11 items-center gap-1.5 rounded-full bg-catalog-teal px-4 text-small font-semibold text-white shadow-raised transition-all hover:brightness-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Download size={17} aria-hidden="true" />
                {t('ficha.photoDownload')}
              </button>
            </header>

            <div
              className="relative flex min-h-0 flex-1 items-center justify-center p-4"
              onClick={() => setPhotoExpanded(false)}
            >
              <img
                src={activePhoto}
                alt={species.photoAlt ?? t('ficha.photoAlt', { name: species.commonName })}
                onClick={(event) => event.stopPropagation()}
                className="max-h-full max-w-full rounded-[16px] object-contain shadow-float"
              />
              {galleryPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(event) => { event.stopPropagation(); movePhoto(-1); }}
                    disabled={photoIndex === 0}
                    aria-label={t('ficha.photoPrevious')}
                    className="absolute left-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white disabled:opacity-35"
                  >
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={(event) => { event.stopPropagation(); movePhoto(1); }}
                    disabled={photoIndex >= galleryPhotos.length - 1}
                    aria-label={t('ficha.photoNext')}
                    className="absolute right-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white disabled:opacity-35"
                  >
                    <ChevronRight size={20} aria-hidden="true" />
                  </button>
                </>
              )}
              {activePhoto && activePhoto !== pendingPhoto && userPhotos.includes(activePhoto) && onDeletePhoto && (
                <button
                  type="button"
                  onClick={(event) => { event.stopPropagation(); handleDeleteActivePhoto(); }}
                  aria-label={t('ficha.deletePhoto')}
                  className="absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-danger text-white shadow-raised transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Trash2 size={19} aria-hidden="true" />
                </button>
              )}
            </div>

            {species.photoCredit && activePhoto === species.photoUrl && (
              <p className="px-4 pb-[max(16px,env(safe-area-inset-bottom,0px))] text-center text-caption text-catalog-line">
                {t('ficha.photoCredit', { credit: species.photoCredit })}
              </p>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

export default FichaPlantaPage;
