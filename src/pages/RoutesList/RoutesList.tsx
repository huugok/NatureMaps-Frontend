// Merge con NM-20 (#62): priorizar la UI y tokens de esta rama; integrar solo
// el porcentaje de progreso de NM-20 en la barra de cada tarjeta.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Compass, Landmark, Plus, Route as RouteIcon, SlidersHorizontal, Store, Trees } from 'lucide-react';
import { DownloadedRoutes } from '../../components/OfflineRoute';
import { DownloadedZones } from '../../components/OfflineZone';
import { Page } from '../../components/Page';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { EmptyState } from '../../components/ui/EmptyState';
import { SectionLabel } from '../../components/ui/SectionLabel';
import { useApp } from '../../context/useApp';
import { useAuth } from '../../context/useAuth';
import { formatDistance, formatDuration } from '../../i18n/format';
import { routeStore } from '../../services/offlineRouteStorage';
import { fetchRouteList } from '../../services/routes';
import type { RouteShape, RouteSummary, RouteTheme } from '../../services/routes';

type ListState = { status: 'loading' } | { status: 'ready'; routes: RouteSummary[] } | { status: 'error' };
type CatalogFilter = 'all' | 'corta' | 'media' | 'larga' | 'mine' | 'recommended';

const INITIAL_VISIBLE = 6;
const THEMES: RouteTheme[] = ['botanica', 'cultural', 'mixta', 'sponsor'];

let savedScrollTop = 0;

function themeIcon(theme: RouteTheme) {
  if (theme === 'botanica') return Trees;
  if (theme === 'cultural') return Landmark;
  if (theme === 'sponsor') return Store;
  return Compass;
}

function ThemeBadge({ theme }: { theme: RouteTheme }) {
  const { t } = useApp();
  return <Badge>{t(`routes.theme.${theme}`)}</Badge>;
}

function ShapeBadge({ shape }: { shape: RouteShape }) {
  const { t } = useApp();
  return <Badge>{shape === 'circular' ? t('routes.shape.circular') : t('routes.shape.lineal')}</Badge>;
}

function RouteCard({ route, available, onOpen }: { route: RouteSummary; available: boolean; onOpen: (route: RouteSummary) => void }) {
  const { t, lang } = useApp();
  const ThumbIcon = themeIcon(route.theme);

  return (
    <button
      type="button"
      className="flex w-full items-start gap-3 rounded-card border border-line bg-surface p-3.5 text-left shadow-catalog-card transition-transform active:scale-[0.99]"
      onClick={() => onOpen(route)}
      aria-label={route.name}
    >
      <span
        aria-hidden="true"
        className="grid size-16 shrink-0 place-items-center rounded-control bg-catalog-soft text-catalog-dark"
      >
        <ThumbIcon size={24} strokeWidth={1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="font-display text-body font-bold text-ink text-balance break-words">{route.name}</span>
          <ShapeBadge shape={route.shape} />
        </span>
        <span className="mt-1 block line-clamp-2 text-small text-muted text-pretty break-words">{route.description}</span>
        <span className="mt-2 flex flex-wrap items-center gap-1.5 text-caption text-muted">
          <span>{formatDistance(route.distanceMeters, lang)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDuration(route.durationSeconds, lang)}</span>
          <span aria-hidden="true">·</span>
          <span>{t('routes.stopsCount', { n: route.stopsCount })}</span>
        </span>
        <span className="mt-2 flex flex-wrap gap-1.5">
          <ThemeBadge theme={route.theme} />
          {available && <Badge>{t('routeOffline.available')}</Badge>}
        </span>
        <span className="mt-2.5 block h-1.5 w-full overflow-hidden rounded-full bg-catalog-soft" aria-hidden="true">
          <span className="block h-full w-0 rounded-full bg-catalog-teal" />
        </span>
      </span>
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
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [themeFilter, setThemeFilter] = useState<RouteTheme | null>(null);
  const [showThemeFilter, setShowThemeFilter] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void routeStore().all().then((records) => {
        if (active) setDownloaded(new Set(records.filter((record) => record.tiles).map((record) => record.routeId)));
      }).catch(() => {
        if (active) setDownloaded(new Set());
      });
    };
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

  const openRoute = (route: RouteSummary) => {
    const scroller = listRef.current?.closest('main');
    savedScrollTop = scroller?.scrollTop ?? 0;
    navigate(`/rutas/${route.id}`);
  };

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

  useEffect(() => {
    if (state.status !== 'ready' || savedScrollTop <= 0) return;
    const scroller = listRef.current?.closest('main');
    if (!scroller) return;
    scroller.scrollTop = savedScrollTop;
  }, [state]);

  const { mine, recommended, accessibleRoutes } = useMemo(() => {
    if (state.status !== 'ready') return { mine: [], recommended: [], accessibleRoutes: [] };
    const own = state.routes.filter(
      (route) => route.origin === 'Usuario' && user?.kind === 'user' && (route.userId === user.id || user.isAdmin === true),
    );
    const rec = state.routes.filter((route) => route.origin !== 'Usuario');
    return { mine: own, recommended: rec, accessibleRoutes: [...own, ...rec] };
  }, [state, user]);

  const collections = useMemo(() => {
    const items: Array<{ id: string; title: string; count: number; theme?: RouteTheme; targetFilter?: CatalogFilter }> = [];
    if (recommended.length > 0) {
      items.push({ id: 'recommended', title: t('routes.section.recommended'), count: recommended.length, targetFilter: 'recommended' });
    }
    for (const theme of ['botanica', 'cultural', 'mixta'] as const) {
      const count = accessibleRoutes.filter((route) => route.theme === theme).length;
      if (count > 0) items.push({ id: theme, title: t(`routes.theme.${theme}`), count, theme });
    }
    return items;
  }, [accessibleRoutes, recommended.length, t]);

  const filteredRoutes = useMemo(() => {
    return accessibleRoutes.filter((route) => {
      if (filter === 'mine' && route.origin !== 'Usuario') return false;
      if (filter === 'recommended' && route.origin === 'Usuario') return false;
      if ((filter === 'corta' || filter === 'media' || filter === 'larga') && route.lengthCategory !== filter) return false;
      if (themeFilter && route.theme !== themeFilter) return false;
      return true;
    });
  }, [accessibleRoutes, filter, themeFilter]);

  const isDefaultView = filter === 'all' && themeFilter === null;
  const catalogRoutes = isDefaultView ? recommended : filteredRoutes;
  const visibleCatalog = catalogRoutes.slice(0, visibleCount);

  const filterChips: Array<{ id: CatalogFilter; label: string }> = [
    { id: 'all', label: t('routes.filter.all') },
    { id: 'corta', label: t('routes.filter.short') },
    { id: 'media', label: t('routes.filter.medium') },
    { id: 'larga', label: t('routes.filter.long') },
    { id: 'mine', label: t('routes.section.mine') },
    { id: 'recommended', label: t('routes.section.recommended') },
  ];

  return (
    <Page
      title={t('routes.catalogTitle')}
      subtitle={t('routes.subtitle')}
      actions={
        <Button to="/rutas/nueva" icon={Plus} size="sm" className="bg-catalog-teal text-on-accent">
          {t('routes.create.cta')}
        </Button>
      }
    >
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
            className="rounded-full bg-catalog-teal px-4 py-2 text-small font-bold text-on-accent"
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
        <div ref={listRef} className="flex flex-col gap-5 pb-24">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {filterChips.map((chip) => (
              <Chip
                key={chip.id}
                active={filter === chip.id && themeFilter === null}
                onClick={() => {
                  setFilter(chip.id);
                  setThemeFilter(null);
                  setVisibleCount(INITIAL_VISIBLE);
                }}
              >
                {chip.label}
              </Chip>
            ))}
          </div>

          {collections.length > 0 && (
            <section aria-label={t('routes.collections.title')}>
              <SectionLabel>{t('routes.collections.title')}</SectionLabel>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                {collections.map((item) => {
                  const Icon = item.theme ? themeIcon(item.theme) : Compass;
                  const active = (item.theme && themeFilter === item.theme) || (item.targetFilter && filter === item.targetFilter);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setVisibleCount(INITIAL_VISIBLE);
                        if (item.theme) {
                          setFilter('all');
                          setThemeFilter((current) => (current === item.theme ? null : item.theme!));
                        } else if (item.targetFilter) {
                          setThemeFilter(null);
                          setFilter((current) => (current === item.targetFilter ? 'all' : item.targetFilter!));
                        }
                      }}
                      className={`flex items-center gap-2.5 rounded-card border p-3 text-left shadow-catalog-card transition-colors ${
                        active ? 'border-catalog-teal bg-catalog-soft' : 'border-line bg-surface'
                      }`}
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-control bg-catalog-soft text-catalog-dark" aria-hidden="true">
                        <Icon size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-small font-bold text-ink">{item.title}</span>
                        <span className="block text-caption text-muted">{item.count}</span>
                      </span>
                      <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {isDefaultView && (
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
          )}

          <section aria-label={isDefaultView ? t('routes.section.recommended') : t('routes.allRoutes')}>
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>{t('routes.allRoutes')}</SectionLabel>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={SlidersHorizontal}
                onClick={() => setShowThemeFilter((open) => !open)}
              >
                {t('routes.filter.button')}
              </Button>
            </div>
            {showThemeFilter && (
              <div className="mt-2 flex flex-wrap gap-2">
                {THEMES.map((theme) => (
                  <Chip
                    key={theme}
                    active={themeFilter === theme}
                    onClick={() => {
                      setVisibleCount(INITIAL_VISIBLE);
                      setThemeFilter((current) => (current === theme ? null : theme));
                    }}
                  >
                    {t(`routes.theme.${theme}`)}
                  </Chip>
                ))}
              </div>
            )}
            {visibleCatalog.length === 0 ? (
              <p className="mt-2 text-small text-muted">{t('routes.empty')}</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-3">
                {visibleCatalog.map((route) => (
                  <li key={route.id}>
                    <RouteCard route={route} available={downloaded.has(route.id)} onOpen={openRoute} />
                  </li>
                ))}
              </ul>
            )}
            {catalogRoutes.length > visibleCount && (
              <div className="mt-3">
                <Button
                  type="button"
                  variant="secondary"
                  block
                  onClick={() => setVisibleCount((count) => count + INITIAL_VISIBLE)}
                >
                  {t('routes.showMore')}
                </Button>
              </div>
            )}
          </section>
        </div>
      )}
      <DownloadedRoutes />
      <DownloadedZones />
    </Page>
  );
}
