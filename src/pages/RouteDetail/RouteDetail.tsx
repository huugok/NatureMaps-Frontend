import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Footprints, Heart, Landmark, MapPin, RotateCcw, Route as RouteIcon } from 'lucide-react';
import { OfflineRouteCard, SavedStopCards } from '../../components/OfflineRoute';
import { Page } from '../../components/Page';
import { Badge } from '../../components/ui/Badge';
import { useApp } from '../../context/useApp';
import { useAuth } from '../../context/useAuth';
import { useSavedItems } from '../../hooks/useSavedItems';
import { routeItemKey } from '../../services/savedItems';
import { useLocationPermission } from '../../components/Location';
import { formatDistance, formatDuration } from '../../i18n/format';
import {
  ROUTE_PROGRESS_EVENT,
  clearRouteProgress,
  deriveRouteProgress,
  loadRouteProgress,
  saveRouteProgress,
  setApproachingRouteId,
  startRouteProgress,
} from '../../services/routeProgress';
import type { RouteProgress } from '../../services/routeProgress';
import { fetchRouteAccess, fetchRouteDetail, RouteUnavailableOfflineError } from '../../services/routes';
import type { RouteAccess, RouteDetail as RouteDetailData, RouteStop } from '../../services/routes';
import { RouteMap } from './RouteMap';
import { RouteEditor } from './RouteEditor';

/** Ficha de una ruta del catálogo (/rutas/:id): mapa del recorrido, datos
 * principales (tema, forma, longitud, duración, paradas), descripción y lista
 * de paradas en orden. Los datos vienen de BD: el mapa se pinta al instante.
 * Al pulsar una parada de planta se abre su ficha (como en el mapa). */

type DetailState =
  | { status: 'loading' }
  | { status: 'ready'; route: RouteDetailData }
  | { status: 'offlineUnavailable' }
  | { status: 'notFound' }
  | { status: 'error' };

export interface RouteDetailProps {
  /** Responde al toque de una parada de la ruta (abre su ficha). */
  onOpenStop?: (stop: RouteStop) => void;
}

export function RouteDetail({ onOpenStop }: RouteDetailProps = {}) {
  const { t, lang } = useApp();
  const { user } = useAuth();
  const { isFavorite, toggleFavorite, recordHistory } = useSavedItems();
  const navigate = useNavigate();
  const { id } = useParams();
  const [state, setState] = useState<DetailState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);
  const [access, setAccess] = useState<RouteAccess | null>(null);
  const { position } = useLocationPermission();

  const routeId = id !== undefined && /^\d+$/.test(id) ? Number(id) : null;
  const [progress, setProgress] = useState<RouteProgress | null>(() => (
    routeId !== null ? loadRouteProgress(routeId) : null
  ));

  useEffect(() => {
    const sync = () => setProgress(routeId !== null ? loadRouteProgress(routeId) : null);
    sync();
    window.addEventListener(ROUTE_PROGRESS_EVENT, sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener(ROUTE_PROGRESS_EVENT, sync);
      window.removeEventListener('focus', sync);
    };
  }, [routeId]);

  const derivedProgress = useMemo(
    () => (progress && state.status === 'ready' ? deriveRouteProgress(progress, state.route.stops) : null),
    [progress, state],
  );
  const stopStates = useMemo(() => derivedProgress?.stopStates, [derivedProgress]);

  useEffect(() => {
    if (routeId === null) return;
    let cancelled = false;
    fetchRouteDetail(routeId)
      .then((route) => {
        if (!cancelled) setState({ status: 'ready', route });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ status: error instanceof RouteUnavailableOfflineError ? 'offlineUnavailable' : error && typeof error === 'object' && (error as { status?: number }).status === 404 ? 'notFound' : 'error' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [routeId, attempt]);

  useEffect(() => {
    if (state.status !== 'ready') return;
    recordHistory({
      kind: 'route',
      itemKey: routeItemKey(state.route.id),
      title: state.route.name,
      subtitle: state.route.theme,
      routeId: state.route.id,
      interaction: 'visited',
    });
  }, [state.status, state.status === 'ready' ? state.route.id : null, recordHistory]);

  // Como en Google Maps: al abrir la ficha se calcula distancia y tiempo al
  // inicio. El seguimiento en tiempo real empieza al pulsar «Ir a la ruta».
  useEffect(() => {
    if (state.status !== 'ready') return;
    // Sin posición (escritorio sin GPS) se calcula desde Valencia para que el
    // botón «Ir a la ruta» siga disponible; con GPS se usa la ubicación real.
    const from = position ?? { latitude: 39.4699, longitude: -0.3763 };
    let cancelled = false;
    fetchRouteAccess(state.route.id, from)
      .then((data) => { if (!cancelled) setAccess(data); })
      .catch(() => { if (!cancelled) setAccess(null); });
    return () => { cancelled = true; };
  }, [state, position?.latitude, position?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  if (routeId === null) {
    return (
      <Page title={t('routes.title')} back>
        <p role="alert" className="text-small text-muted">
          {t('routes.notFound')}
        </p>
      </Page>
    );
  }

  if (state.status === 'loading') {
    return (
      <Page title={t('routes.title')} back>
        <p role="status" className="text-small text-muted">
          {t('routes.loading')}
        </p>
      </Page>
    );
  }

  if (state.status === 'notFound' || state.status === 'error' || state.status === 'offlineUnavailable') {
    return (
      <Page title={t('routes.title')} back>
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-small text-muted">
            {state.status === 'offlineUnavailable' ? t('routeOffline.unavailable') : state.status === 'notFound' ? t('routes.notFound') : t('routes.error')}
          </p>
          <button
            type="button"
            className="rounded-full bg-accent px-4 py-2 text-small font-bold text-on-accent"
            onClick={() => {
              setState({ status: 'loading' });
              setAttempt((attempts) => attempts + 1);
            }}
          >
            {t('routes.retry')}
          </button>
        </div>
      </Page>
    );
  }

  const route = state.route;
  const routeKey = routeItemKey(route.id);
  const routeFavorite = isFavorite('route', routeKey);
  const theme = route.theme === 'botanica'
    ? t('routes.theme.botanica')
    : route.theme === 'cultural'
      ? t('routes.theme.cultural')
      : route.theme === 'sponsor'
        ? t('routes.theme.sponsor')
        : t('routes.theme.mixta');
  const shape = route.shape === 'circular' ? t('routes.shape.circular') : t('routes.shape.lineal');

  return (
    <Page
      title={route.name}
      subtitle={theme}
      back
      settings={false}
      flush
      actions={(
        <button
          type="button"
          onClick={() =>
            toggleFavorite({
              kind: 'route',
              itemKey: routeKey,
              title: route.name,
              subtitle: theme,
              routeId: route.id,
            })}
          aria-pressed={routeFavorite}
          aria-label={routeFavorite ? t('ficha.favoriteRemove') : t('ficha.favoriteAdd')}
          className="liquid-glass-pill flex size-11 shrink-0 items-center justify-center rounded-full text-catalog-dark transition-colors hover:bg-catalog-soft/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
        >
          <Heart
            size={20}
            fill={routeFavorite ? 'currentColor' : 'none'}
            className={routeFavorite ? 'text-danger' : 'text-catalog-dark'}
            aria-hidden="true"
          />
        </button>
      )}
    >
      {!editing && (
        <div className="mx-4 h-64 shrink-0 overflow-hidden rounded-[26px] border border-catalog-line/55 shadow-catalog-card">
          <RouteMap route={route} onOpenStop={onOpenStop} stopStates={stopStates} />
        </div>
      )}
      {editing ? (
        <div className="px-4 py-4">
          <RouteEditor
            route={route}
            onSaved={(updated) => { setState({ status: 'ready', route: updated }); setEditing(false); setNotice(t('routes.saved')); }}
            onDeleted={() => navigate('/rutas')}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : (
      <div className="flex flex-1 flex-col gap-3.5 px-4 py-4">
        <div className="liquid-glass-card flex flex-col gap-3.5 rounded-[24px] p-4">
          <div className="flex flex-wrap gap-2">
            <Badge>{theme}</Badge>
            <Badge>{shape}</Badge>
            {derivedProgress?.completed && <Badge solid>{t('routes.completed')}</Badge>}
          </div>
          {derivedProgress && (
            <p className="text-small font-semibold tabular-nums text-ink-2">
              {t('map.routeDiscoveredCount', {
                total: derivedProgress.totalStops,
                discovered: derivedProgress.discoveredCount,
              })}
            </p>
          )}
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted">
            <li className="flex items-center gap-1.5">
              <RouteIcon aria-hidden className="size-3.5 text-catalog-dark" />
              {formatDistance(route.distanceMeters, lang)}
            </li>
            <li className="flex items-center gap-1.5">
              <Footprints aria-hidden className="size-3.5 text-catalog-dark" />
              {formatDuration(route.durationSeconds, lang)}
            </li>
            <li className="flex items-center gap-1.5">
              <MapPin aria-hidden className="size-3.5 text-catalog-dark" />
              {t('routes.stopsCount', { n: route.stopsCount })}
            </li>
          </ul>
          <p className="text-small leading-relaxed text-ink-2 text-pretty break-words">{route.description}</p>

          {derivedProgress?.completed ? (
            <div className="flex flex-col gap-3">
              <p
                role="status"
                className="rounded-2xl border border-catalog-line bg-catalog-soft px-4 py-3 text-small font-bold text-catalog-night"
              >
                {t('map.routeCompleted')}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    clearRouteProgress(route.id);
                    setProgress(startRouteProgress(route.id));
                    navigate(`/mapa?verRuta=${route.id}`);
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-catalog-teal px-5 text-small font-bold text-on-accent shadow-catalog-card transition-[transform,background-color] hover:bg-catalog-dark active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  {t('routes.restart')}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!progress) setProgress(startRouteProgress(route.id));
                  else saveRouteProgress(progress);
                  navigate(`/mapa?verRuta=${route.id}`);
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-catalog-teal px-5 text-small font-bold text-on-accent shadow-catalog-card transition-[transform,background-color] hover:bg-catalog-dark active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
              >
                <Footprints size={16} aria-hidden="true" />
                {progress ? t('map.resumeRoute') : t('routes.start')}
              </button>
              {user?.kind === 'user' && (user.isAdmin === true || (route.userId !== 1 && route.userId === user.id)) && !editing && (
                <button type="button" onClick={() => setEditing(true)}
                  className="liquid-glass-pill inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-small font-bold text-catalog-dark transition hover:bg-catalog-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2">
                  <RouteIcon size={16} aria-hidden="true" />{t('routes.edit')}
                </button>
              )}
            </div>
          )}
        </div>

        {access && !derivedProgress?.completed && (
          <div className="liquid-glass-card rounded-[24px] p-4 text-small text-ink">
            <p>{t('routes.accessInfo', {
              distance: formatDistance(access.distanceMeters, lang),
              duration: formatDuration(access.durationSeconds, lang),
            })}</p>
            <button
              type="button"
              onClick={() => {
                setApproachingRouteId(route.id);
                navigate(`/mapa?verRuta=${route.id}&irAlInicio=1`);
              }}
              className="mt-2.5 min-h-11 rounded-full bg-catalog-teal px-5 text-small font-bold text-on-accent shadow-catalog-card transition hover:bg-catalog-dark active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
            >
              {t('routes.goToRoute')}
            </button>
          </div>
        )}
        {notice && (
          <p role="status" className="text-caption text-muted">
            {notice}
          </p>
        )}
        <OfflineRouteCard key={route.id} routeId={route.id} />

        <section aria-label={t('routes.stopsList')} className="liquid-glass-card rounded-[24px] p-4">
          <h2 className="font-display text-body font-bold">{t('routes.stopsList')}</h2>
          <ol className="mt-2 flex flex-col gap-1">
            {route.stops.map((stop, index) => {
              const stopState = derivedProgress?.stopStates[index];
              const isDiscovered = stopState === 'discovered';
              const isActive = stopState === 'active';
              const badgeColor = isDiscovered
                ? 'var(--color-catalog-teal)'
                : stop.kind === 'planta'
                  ? 'var(--color-accent)'
                  : stop.kind === 'sponsor'
                    ? 'var(--color-sponsor)'
                    : 'var(--color-place)';
              const label = (
                <>
                  <span
                    className={`relative grid size-7 shrink-0 place-items-center rounded-full ${isActive ? 'ring-2 ring-accent ring-offset-1' : ''}`}
                    data-stop-state={stopState}
                    aria-hidden
                  >
                    {stop.kind === 'planta' ? (
                      <span className="plant-pin__icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                          <path d="M20 4C10 4 4 9 4 16c0 1.5.4 2.9 1.1 4C6.5 14 11 11 16 10c-4 2-7 5-8.5 10.5C16 20 20 13 20 4Z" fill="currentColor" />
                        </svg>
                      </span>
                    ) : stop.kind === 'sponsor' ? (
                      <span
                        className="grid size-7 place-items-center rounded-full border-2 border-surface text-caption font-bold text-on-accent shadow-sm"
                        style={{ backgroundColor: badgeColor }}
                      >
                        ★
                      </span>
                    ) : (
                      <span className="poi-pin__icon">
                        <Landmark size={14} strokeWidth={2.2} aria-hidden="true" />
                      </span>
                    )}
                    <span
                      className="absolute -top-1 -right-1 grid min-w-4 h-4 place-items-center rounded-full px-1 text-[10px] leading-none font-bold text-on-accent shadow-sm"
                      style={{ backgroundColor: isDiscovered ? 'var(--color-catalog-teal)' : 'var(--color-ink)' }}
                    >
                      {isDiscovered ? '✓' : index + 1}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 text-balance break-words">
                    {stop.name}
                    <span className="ml-2 text-caption text-muted">
                      {stop.kind === 'planta' ? t('routes.stopPlant') : stop.kind === 'sponsor' ? t('routes.stopSponsor') : t('routes.stopPoi')}
                      {isDiscovered && ` · ${t('routes.stopDiscovered')}`}
                      {isActive && ` · ${t('routes.stopActive')}`}
                    </span>
                  </span>
                </>
              );
              // Solo las plantas tienen ficha: las de POI quedan como texto.
              if (stop.kind === 'planta' && onOpenStop) {
                return (
                  <li key={`${stop.kind}-${stop.id}`}>
                    <button
                      type="button"
                      onClick={() => onOpenStop(stop)}
                      className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-left text-small transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {label}
                    </button>
                  </li>
                );
              }
              return (
                <li key={`${stop.kind}-${stop.id}`} className="flex items-center gap-3 px-2 py-2 text-small">
                  {label}
                </li>
              );
            })}
          </ol>
        </section>
        <SavedStopCards key={`saved-${route.id}`} routeId={route.id} />
      </div>
      )}
    </Page>
  );
}
