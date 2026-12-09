import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Footprints, MapPin, Plus, Route as RouteIcon } from 'lucide-react';
import { Page } from '../../components/Page';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { SectionLabel } from '../../components/ui/SectionLabel';
import { useApp } from '../../context/useApp';
import { useAuth } from '../../context/useAuth';
import { formatDistance, formatDuration } from '../../i18n/format';
import { routeStore } from '../../services/offlineRouteStorage';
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

function RouteCard({ route, available, onOpen }: { route: RouteSummary, available: boolean, onOpen: (route: RouteSummary) => void }) {
  const { t, lang } = useApp();
  return (
    <button
      type="button"
      className="w-full rounded-card bg-surface p-4 text-left shadow-raised transition-transform active:scale-[0.99]"
      onClick={() => onOpen(route)}
      aria-label={route.name}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-body font-bold text-balance break-words">{route.name}</h2>
        <ShapeBadge shape={route.shape} />
      </div>
      <p className="mt-1.5 text-small text-muted text-pretty break-words">{route.description}</p>
      <div className="mt-2">
        <ThemeBadge theme={route.theme} />
        {available && <span className="ml-2"><Badge>{t('routeOffline.available')}</Badge></span>}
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
  );
}

export function RoutesList() {
  const { t } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [downloaded, setDownloaded] = useState<Set<number>>(() => new Set());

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
  const listRef = useRef<HTMLDivElement | null>(null);

  /** Abre la ficha de una ruta guardando dónde estaba la lista. */
  const openRoute = (route: RouteSummary) => {
    // El contenedor con scroll es el <main> de TabLayout.
    const scroller = listRef.current?.closest('main');
    savedScrollTop = scroller?.scrollTop ?? 0;
    navigate(`/rutas/${route.id}`);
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

  const mine = state.status === 'ready'
    ? state.routes.filter((route) => route.origin === 'Usuario' && user?.kind === 'user' && (route.userId === user.id || user.isAdmin === true))
    : [];
  const recommended = state.status === 'ready'
    ? state.routes.filter((route) => route.origin !== 'Usuario')
    : [];

  return (
    <Page title={t('routes.title')} subtitle={t('routes.subtitle')}>
      <div className="mb-3 flex justify-end">
        <Button to="/rutas/nueva" icon={Plus} size="sm">
          {t('routes.create.cta')}
        </Button>
      </div>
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
      {state.status === 'ready' && state.routes.length > 0 && (
        <div ref={listRef} className="flex flex-col gap-5">
          <section aria-label={t('routes.section.mine')}>
            <SectionLabel>{t('routes.section.mine')}</SectionLabel>
            {mine.length === 0 ? (
              <p className="mt-2 text-small text-muted">{t('routes.section.mineEmpty')}</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-3">
                {mine.map((route) => (
                  <li key={route.id}>
                    <RouteCard route={route} available={downloaded.has(route.id)} onOpen={openRoute} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {recommended.length > 0 && (
            <section aria-label={t('routes.section.recommended')}>
              <SectionLabel>{t('routes.section.recommended')}</SectionLabel>
              <ul className="mt-2 flex flex-col gap-3">
                {recommended.map((route) => (
                  <li key={route.id}>
                    <RouteCard route={route} available={downloaded.has(route.id)} onOpen={openRoute} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      <DownloadedRoutes />
      <DownloadedZones />
    </Page>
  );
}
