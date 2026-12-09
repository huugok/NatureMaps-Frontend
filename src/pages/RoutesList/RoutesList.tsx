// Merge con NM-20 (#62): priorizar la UI y tokens de esta rama; integrar solo
// el porcentaje de progreso de NM-20 en la barra de cada tarjeta.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Compass, Landmark, Plus, Route as RouteIcon, SlidersHorizontal, Store, Trees } from 'lucide-react';
import { DownloadedRoutes } from '../../components/OfflineRoute';
import { DownloadedZones } from '../../components/OfflineZone';
import { Page } from '../../components/Page';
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

function RouteBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex self-start rounded-full bg-white/90 px-2.5 py-0.5 text-caption font-bold tracking-wide text-catalog-dark">
      {children}
    </span>
  );
}

function FilterPill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-3.25 py-1.75 text-small font-medium transition-transform active:scale-95 ${
        active
          ? 'border-white bg-white text-catalog-dark shadow-catalog-card'
          : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
      }`}
    >
      {children}
    </button>
  );
}

function RouteSectionLabel({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-caption font-bold uppercase tracking-wider text-catalog-soft">{children}</p>;
}

function ThemeBadge({ theme }: { theme: RouteTheme }) {
  const { t } = useApp();
  return <RouteBadge>{t(`routes.theme.${theme}`)}</RouteBadge>;
}

function ShapeBadge({ shape }: { shape: RouteShape }) {
  const { t } = useApp();
  return <RouteBadge>{shape === 'circular' ? t('routes.shape.circular') : t('routes.shape.lineal')}</RouteBadge>;
}

function RouteCard({ route, available, onOpen }: { route: RouteSummary; available: boolean; onOpen: (route: RouteSummary) => void }) {
  const { t, lang } = useApp();
  const ThumbIcon = themeIcon(route.theme);

  return (
    <button
      type="button"
      className="flex w-full items-start gap-3 rounded-card border border-catalog-line route-card-bg p-3.5 text-left text-white shadow-catalog-card transition-transform active:scale-[0.99]"
      onClick={() => onOpen(route)}
      aria-label={route.name}
    >
      <span
        aria-hidden="true"
        className="grid size-14 shrink-0 place-items-center rounded-full bg-catalog-soft text-catalog-dark"
      >
        <ThumbIcon size={24} strokeWidth={1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="font-display text-body font-bold text-white text-balance break-words">{route.name}</span>
          <ShapeBadge shape={route.shape} />
        </span>
        <span className="mt-1 block line-clamp-2 text-small text-catalog-soft text-pretty break-words">{route.description}</span>
        <span className="mt-2 flex flex-wrap items-center gap-1.5 text-caption text-catalog-soft">
          <span>{formatDistance(route.distanceMeters, lang)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDuration(route.durationSeconds, lang)}</span>
          <span aria-hidden="true">·</span>
          <span>{t('routes.stopsCount', { n: route.stopsCount })}</span>
        </span>
        <span className="mt-2 flex flex-wrap gap-1.5">
          <ThemeBadge theme={route.theme} />
          {available && <RouteBadge>{t('routeOffline.available')}</RouteBadge>}
        </span>
        <span className="mt-2.5 block h-1.5 w-full overflow-hidden rounded-full bg-white/20" aria-hidden="true">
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
      settings={false}
      className="route-page-bg text-white [&_header_p]:text-catalog-soft"
      actions={
        <Link
          to="/rutas/nueva"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-small font-bold text-catalog-dark shadow-catalog-card transition hover:bg-white/95 active:scale-[0.97]"
        >
          <Plus size={16} aria-hidden="true" />
          {t('routes.create.cta')}
        </Link>
      }
    >
      <div data-testid="routes-main" className="flex min-h-[60vh] flex-1 flex-col gap-5">
        {state.status === 'loading' && (
          <>
            <p role="status" className="text-small text-catalog-soft">
              {t('routes.loading')}
            </p>
            <div data-testid="routes-loading-skeleton" aria-hidden="true" className="flex flex-col gap-5">
              <div className="flex gap-2 overflow-hidden pb-1">
                {Array.from({ length: 4 }, (_, index) => (
                  <span
                    key={index}
                    className="h-9 w-20 shrink-0 animate-pulse rounded-full border border-white/25 bg-white/10"
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {Array.from({ length: 4 }, (_, index) => (
                  <div
                    key={index}
                    className="h-16 animate-pulse rounded-card border border-catalog-line bg-white/10"
                  />
                ))}
              </div>
              <div className="flex flex-col gap-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <div
                    key={index}
                    className="h-32 animate-pulse rounded-card border border-catalog-line bg-white/10"
                  />
                ))}
              </div>
            </div>
          </>
        )}
        {state.status === 'error' && (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="rounded-panel bg-white px-4 py-2.5 text-small font-bold text-danger-strong shadow-float">
              {t('routes.error')}
            </p>
            <button
              type="button"
              className="rounded-full bg-white px-4 py-2 text-small font-bold text-catalog-dark shadow-catalog-card transition hover:bg-white/95"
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
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
            <span className="mb-2 grid size-16 place-items-center rounded-full bg-catalog-soft text-catalog-dark">
              <RouteIcon size={30} aria-hidden="true" />
            </span>
            <p className="font-display text-heading font-bold text-white">{t('routes.empty')}</p>
            <p className="max-w-[280px] text-small text-catalog-soft">{t('routes.emptyDesc')}</p>
          </div>
        )}
        {state.status === 'ready' && state.routes.length > 0 && (
          <div ref={listRef} className="flex flex-col gap-5">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {filterChips.map((chip) => (
              <FilterPill
                key={chip.id}
                active={filter === chip.id && themeFilter === null}
                onClick={() => {
                  setFilter(chip.id);
                  setThemeFilter(null);
                  setVisibleCount(INITIAL_VISIBLE);
                }}
              >
                {chip.label}
              </FilterPill>
            ))}
          </div>

          {collections.length > 0 && (
            <section aria-label={t('routes.collections.title')}>
              <RouteSectionLabel>{t('routes.collections.title')}</RouteSectionLabel>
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
                      className={`flex items-center gap-2.5 rounded-card border p-3 text-left shadow-catalog-card transition ${
                        active
                          ? 'border-white bg-white/90 text-catalog-night'
                          : 'border-catalog-line route-card-bg text-white hover:brightness-105'
                      }`}
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-catalog-soft text-catalog-dark" aria-hidden="true">
                        <Icon size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-small font-bold ${active ? 'text-catalog-night' : 'text-white'}`}>
                          {item.title}
                        </span>
                        <span className={`block text-caption ${active ? 'text-catalog-dark' : 'text-catalog-soft'}`}>
                          {item.count}
                        </span>
                      </span>
                      <ChevronRight
                        size={16}
                        className={`shrink-0 ${active ? 'text-catalog-dark' : 'text-catalog-soft'}`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {isDefaultView && (
            <section aria-label={t('routes.section.mine')}>
              <RouteSectionLabel>{t('routes.section.mine')}</RouteSectionLabel>
              {mine.length === 0 ? (
                <p className="mt-2 text-small text-catalog-soft">{t('routes.section.mineEmpty')}</p>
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
              <RouteSectionLabel>{t('routes.allRoutes')}</RouteSectionLabel>
              <button
                type="button"
                onClick={() => setShowThemeFilter((open) => !open)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 text-small font-semibold text-white transition hover:bg-white/20 active:scale-[0.97]"
              >
                <SlidersHorizontal size={16} aria-hidden="true" />
                {t('routes.filter.button')}
              </button>
            </div>
            {showThemeFilter && (
              <div className="mt-2 flex flex-wrap gap-2">
                {THEMES.map((theme) => (
                  <FilterPill
                    key={theme}
                    active={themeFilter === theme}
                    onClick={() => {
                      setVisibleCount(INITIAL_VISIBLE);
                      setThemeFilter((current) => (current === theme ? null : theme));
                    }}
                  >
                    {t(`routes.theme.${theme}`)}
                  </FilterPill>
                ))}
              </div>
            )}
            {visibleCatalog.length === 0 ? (
              <p className="mt-2 text-small text-catalog-soft">{t('routes.empty')}</p>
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
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + INITIAL_VISIBLE)}
                  className="flex min-h-12 w-full items-center justify-center rounded-full bg-white/90 px-5 text-small font-bold text-catalog-dark shadow-catalog-card transition hover:bg-white active:scale-[0.98]"
                >
                  {t('routes.showMore')}
                </button>
              </div>
            )}
          </section>
          </div>
        )}
      </div>
      <div
        data-testid="routes-downloads-section"
        className="mt-2 pt-2 pb-[calc(7rem+env(safe-area-inset-bottom))] text-ink"
      >
        <DownloadedRoutes />
        <DownloadedZones />
      </div>
    </Page>
  );
}
