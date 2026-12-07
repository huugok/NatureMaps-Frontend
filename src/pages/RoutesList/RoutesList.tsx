import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Footprints, MapPin, RotateCcw, Route as RouteIcon } from 'lucide-react';
import { Page } from '../../components/Page';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { useApp } from '../../context/useApp';
import { formatDistance, formatDuration } from '../../i18n/format';
import { routeStore } from '../../services/offlineRouteStorage';
import {
  ROUTE_PROGRESS_EVENT,
  clearRouteProgress,
  isRouteInProgress,
  loadActiveRouteProgress,
  loadAllRouteProgress,
  loadApproachingRouteId,
  startRouteProgress,
} from '../../services/routeProgress';
import type { RouteProgress } from '../../services/routeProgress';
import { fetchRouteList } from '../../services/routes';
import type { RouteShape, RouteSummary, RouteTheme } from '../../services/routes';
import { DownloadedRoutes } from '../../components/OfflineRoute';
import { DownloadedZones } from '../../components/OfflineZone'

/** Rutas: catálogo predefinido del backend (GET /routes). Cada tarjeta lleva
 * nombre, tema, longitud, duración y número de paradas; la ficha abre en
 * /rutas/:id. Sin filtros: son 9 rutas y caben en una pantalla. */

type ListState = { status: 'loading' } | { status: 'ready'; routes: RouteSummary[] } | { status: 'error' };

// Posición del scroll del listado: al abrir una ruta la pantalla se sustituye,
// así que se guarda y se restaura al volver (la lista se lee como un scroll
// continuo, no como una pantalla nueva).
let savedScrollTop = 0;

/** Etiqueta del tema y de la forma de la ruta: con las dos se distinguen las
 * rutas del catálogo (el tema dice de qué va; la forma, si cierra el anillo o
 * va recta). */
function ThemeBadge({ theme }: { theme: RouteTheme }) {
  const { t } = useApp();
  const label = theme === 'botanica'
    ? t('routes.theme.botanica')
    : theme === 'cultural'
      ? t('routes.theme.cultural')
      : theme === 'sponsor'
        ? t('routes.theme.sponsor')
        : t('routes.theme.mixta');
  return <Badge>{label}</Badge>;
}

function ShapeBadge({ shape }: { shape: RouteShape }) {
  const { t } = useApp();
  return <Badge>{shape === 'circular' ? t('routes.shape.circular') : t('routes.shape.lineal')}</Badge>;
}

interface ProgressSnapshot {
  byRoute: Record<number, RouteProgress>;
  approachingId: number | null;
  activeInProgressId: number | null;
}

function readProgressSnapshot(): ProgressSnapshot {
  const active = loadActiveRouteProgress();
  return {
    byRoute: loadAllRouteProgress(),
    approachingId: loadApproachingRouteId(),
    activeInProgressId: active && !active.completed ? active.routeId : null,
  };
}

function RouteCard({
  route,
  available,
  progress,
  activeSession,
  onOpen,
  onRestart,
}: {
  route: RouteSummary;
  available: boolean;
  progress?: RouteProgress;
  activeSession: boolean;
  onOpen: (route: RouteSummary) => void;
  onRestart: (route: RouteSummary) => void;
}) {
  const { t, lang } = useApp();
  const pausedInProgress = !activeSession && progress !== undefined && !progress.completed;
  const completed = !activeSession && !pausedInProgress && progress?.completed === true;
  const progressPercent = route.stopsCount > 0
    ? Math.min(100, Math.round(((progress?.discoveredStopIds.length ?? 0) / route.stopsCount) * 100))
    : 0;
  return (
    <div className="rounded-card bg-surface shadow-raised">
      <button
        type="button"
        className="w-full rounded-card p-4 text-left transition-transform active:scale-[0.99]"
        onClick={() => onOpen(route)}
        aria-label={route.name}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-body font-bold text-balance break-words">{route.name}</h2>
          <ShapeBadge shape={route.shape} />
        </div>
        <p className="mt-1.5 text-small text-muted text-pretty break-words">{route.description}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <ThemeBadge theme={route.theme} />
          {available && <Badge>{t('routeOffline.available')}</Badge>}
          {activeSession && <Badge solid>{t('routes.inProgress')}</Badge>}
          {pausedInProgress && <Badge solid>{t('routes.inProgressPercent', { percent: progressPercent })}</Badge>}
          {completed && <Badge solid>{t('routes.completed')}</Badge>}
        </div>
        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted">
          <li className="flex items-center gap-1.5">
            <RouteIcon aria-hidden className="size-3.5" />
            {formatDistance(route.distanceMeters, lang)}
          </li>
          <li className="flex items-center gap-1.5">
            <Footprints aria-hidden className="size-3.5" />
            {formatDuration(route.durationSeconds, lang)}
          </li>
          <li className="flex items-center gap-1.5">
            <MapPin aria-hidden className="size-3.5" />
            {t('routes.stopsCount', { n: route.stopsCount })}
          </li>
        </ul>
      </button>
      {completed && (
        <div className="border-t border-line px-4 py-2.5">
          <button
            type="button"
            onClick={() => onRestart(route)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface-2 px-3.5 text-caption font-bold text-accent transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <RotateCcw size={14} aria-hidden="true" />
            {t('routes.restart')}
          </button>
        </div>
      )}
    </div>
  );
}

export function RoutesList() {
  const { t } = useApp();
  const navigate = useNavigate();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [downloaded, setDownloaded] = useState<Set<number>>(() => new Set());
  const [progressSnapshot, setProgressSnapshot] = useState<ProgressSnapshot>(readProgressSnapshot);

  useEffect(() => {
    const refreshProgress = () => setProgressSnapshot(readProgressSnapshot());
    window.addEventListener(ROUTE_PROGRESS_EVENT, refreshProgress);
    window.addEventListener('focus', refreshProgress);
    return () => {
      window.removeEventListener(ROUTE_PROGRESS_EVENT, refreshProgress);
      window.removeEventListener('focus', refreshProgress);
    };
  }, []);

  // La ruta en curso (yendo al inicio o con seguimiento activo) va siempre primera.
  const orderedRoutes = useMemo(() => {
    if (state.status !== 'ready') return [];
    const { byRoute, approachingId, activeInProgressId } = progressSnapshot;
    const priorityOf = (id: number): number => {
      if (approachingId === id || activeInProgressId === id) return 0;
      if (isRouteInProgress(id, byRoute, approachingId)) return 1;
      return 2;
    };
    return [...state.routes].sort((a, b) => priorityOf(a.id) - priorityOf(b.id));
  }, [state, progressSnapshot]);

  useEffect(() => {
    let active = true;
    const refresh = () => { void routeStore().all().then((records) => {
      if (active) setDownloaded(new Set(records.filter((record) => record.tiles).map((record) => record.routeId)));
    }).catch(() => { if (active) setDownloaded(new Set()); }); };
    refresh();
    window.addEventListener('naturemaps-route-downloads', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.removeEventListener('naturemaps-route-downloads', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const listRef = useRef<HTMLUListElement | null>(null);

  /** Abre la ficha de una ruta guardando dónde estaba la lista. */
  const openRoute = (route: RouteSummary) => {
    // El contenedor con scroll es el <main> de TabLayout.
    const scroller = listRef.current?.closest('main');
    savedScrollTop = scroller?.scrollTop ?? 0;
    navigate(`/rutas/${route.id}`);
  };

  /** Reinicia una ruta completada y abre el seguimiento desde cero. */
  const restartRoute = (route: RouteSummary) => {
    clearRouteProgress(route.id);
    startRouteProgress(route.id);
    navigate(`/mapa?verRuta=${route.id}`);
  };

  // El catálogo es independiente del idioma (nombres curados en la seed);
  // solo se recarga al reintentar tras un error.
  useEffect(() => {
    let cancelled = false;
    fetchRouteList()
      .then((routes) => {
        if (!cancelled) setState({ status: 'ready', routes });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Al volver de una ficha se restaura la posición en la que estaba la lista.
  useEffect(() => {
    if (state.status !== 'ready' || savedScrollTop <= 0) return;
    const scroller = listRef.current?.closest('main');
    if (!scroller) return;
    scroller.scrollTop = savedScrollTop;
  }, [state]);

  return (
    <Page title={t('routes.title')} subtitle={t('routes.subtitle')}>
      {state.status === 'loading' && (
        <p role="status" className="text-small text-muted">
          {t('routes.loading')}
        </p>
      )}
      {state.status === 'error' && (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-small text-muted">
            {t('routes.error')}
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
      )}
      {state.status === 'ready' && state.routes.length === 0 && (
        <EmptyState icon={RouteIcon} title={t('routes.empty')} description={t('routes.emptyDesc')} />
      )}
      {state.status === 'ready' && orderedRoutes.length > 0 && (
        <ul ref={listRef} className="flex flex-col gap-3" aria-label={t('routes.title')}>
          {orderedRoutes.map((route) => (
            <li key={route.id}>
              <RouteCard
                route={route}
                available={downloaded.has(route.id)}
                progress={progressSnapshot.byRoute[route.id]}
                activeSession={progressSnapshot.approachingId === route.id || progressSnapshot.activeInProgressId === route.id}
                onOpen={openRoute}
                onRestart={restartRoute}
              />
            </li>
          ))}
        </ul>
      )}
      <DownloadedRoutes />
      <DownloadedZones />
    </Page>
  );
}
