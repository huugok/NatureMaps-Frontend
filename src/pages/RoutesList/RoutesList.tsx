import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronRight, Compass, Landmark, Plus, RotateCcw, Route as RouteIcon, SlidersHorizontal, Store, Trees } from 'lucide-react';
import { DownloadedRoutes } from '../../components/OfflineRoute';
import { DownloadedZones } from '../../components/OfflineZone';
import { Page } from '../../components/Page';
import { useApp } from '../../context/useApp';
import { useAuth } from '../../context/useAuth';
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
import { fetchRouteList, getCachedRouteList, invalidateRouteListCache } from '../../services/routes';
import type { RouteShape, RouteSummary, RouteTheme } from '../../services/routes';

type ListState = { status: 'loading' } | { status: 'ready'; routes: RouteSummary[] } | { status: 'error' };
type CatalogFilter = 'all' | 'corta' | 'media' | 'larga' | 'mine' | 'recommended';

const INITIAL_VISIBLE = 6;
const THEMES: RouteTheme[] = ['botanica', 'cultural', 'mixta', 'sponsor'];

let savedScrollTop = 0;

function pickPhoto(pool: readonly string[], seed: number, failed: ReadonlySet<string>): string | null {
  if (pool.length === 0) return null;
  for (let offset = 0; offset < pool.length; offset += 1) {
    const candidate = pool[(Math.abs(seed) + offset) % pool.length]!;
    if (!failed.has(candidate)) return candidate;
  }
  return null;
}

function themeIcon(theme: RouteTheme) {
  if (theme === 'botanica') return Trees;
  if (theme === 'cultural') return Landmark;
  if (theme === 'sponsor') return Store;
  return Compass;
}

function RouteBadge({ children, solid = false }: { children: ReactNode; solid?: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 self-start whitespace-nowrap rounded-full border px-2.5 py-0.5 text-caption font-bold tracking-wide tabular-nums ${
        solid
          ? 'border-catalog-teal bg-catalog-teal text-on-accent'
          : 'border-catalog-line/70 bg-catalog-soft text-catalog-dark'
      }`}
    >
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
      className={`route-carousel__item route-pressable inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-3.25 py-1.75 text-small font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${
        active
          ? 'border-catalog-teal bg-catalog-teal text-on-accent shadow-catalog-card'
          : 'route-card-hover border-catalog-line bg-surface text-catalog-dark'
      }`}
    >
      {children}
    </button>
  );
}

function RouteSectionLabel({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-caption font-bold uppercase tracking-wider text-muted">{children}</p>;
}

function ThemeBadge({ theme }: { theme: RouteTheme }) {
  const { t } = useApp();
  return <RouteBadge>{t(`routes.theme.${theme}`)}</RouteBadge>;
}

function ShapeBadge({ shape }: { shape: RouteShape }) {
  const { t } = useApp();
  return <RouteBadge>{shape === 'circular' ? t('routes.shape.circular') : t('routes.shape.lineal')}</RouteBadge>;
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
  photoUrl,
  progress,
  inProgress,
  onPhotoError,
  onOpen,
  onRestart,
}: {
  route: RouteSummary;
  available: boolean;
  photoUrl: string | null;
  progress?: RouteProgress;
  inProgress: boolean;
  onPhotoError: (url: string) => void;
  onOpen: (route: RouteSummary) => void;
  onRestart: (route: RouteSummary) => void;
}) {
  const { t, lang } = useApp();
  const ThumbIcon = themeIcon(route.theme);
  const completed = !inProgress && progress?.completed === true;
  const progressPercent = completed
    ? 100
    : inProgress && progress && !progress.completed
      ? progress.percent
      : 0;

  return (
    <>
      <button
        type="button"
        className="route-pressable route-card-hover flex min-h-36 w-full items-stretch overflow-hidden rounded-card border border-catalog-line/70 bg-surface text-left text-ink shadow-catalog-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
        onClick={() => onOpen(route)}
        aria-label={route.name}
      >
        <span
          data-card-media="route"
          className="route-card-media relative w-28 shrink-0 self-stretch overflow-hidden rounded-l-card bg-catalog-soft text-catalog-dark"
        >
          {photoUrl ? (
            <img
              src={photoUrl}
              alt=""
              aria-hidden="true"
              onError={() => onPhotoError(photoUrl)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span aria-hidden="true" className="grid h-full w-full place-items-center">
              <ThumbIcon size={28} strokeWidth={1.8} />
            </span>
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col justify-between py-3.5 pr-3.5 pl-2.5">
          <span>
            <span className="flex items-start justify-between gap-2">
              <span className="line-clamp-2 font-display text-body font-bold text-ink text-balance break-words">{route.name}</span>
              <ShapeBadge shape={route.shape} />
            </span>
            <span className="mt-1 block line-clamp-2 text-small text-muted text-pretty break-words">{route.description}</span>
          </span>
          <span>
            <span className="mt-2 flex flex-wrap items-center gap-1.5 text-caption tabular-nums text-muted">
              <span>{formatDistance(route.distanceMeters, lang)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDuration(route.durationSeconds, lang)}</span>
              <span aria-hidden="true">·</span>
              <span>{t('routes.stopsCount', { n: route.stopsCount })}</span>
            </span>
            <span className="mt-2 flex flex-wrap gap-1.5">
              <ThemeBadge theme={route.theme} />
              {available && <RouteBadge>{t('routeOffline.available')}</RouteBadge>}
              {inProgress && <RouteBadge solid>{t('routes.inProgressPercent', { percent: progressPercent })}</RouteBadge>}
              {completed && <RouteBadge solid>{t('routes.completed')}</RouteBadge>}
            </span>
            <span className="mt-2.5 block h-1.5 w-full overflow-hidden rounded-full bg-catalog-soft" aria-hidden="true">
              <span
                className="block h-full rounded-full bg-catalog-teal transition-[width] duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </span>
          </span>
        </span>
      </button>
      {completed && (
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => onRestart(route)}
            className="route-pressable inline-flex min-h-11 items-center gap-2 rounded-full border border-catalog-line bg-catalog-soft px-3.5 text-caption font-bold text-catalog-dark transition-colors hover:bg-catalog-teal hover:text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
          >
            <RotateCcw size={14} aria-hidden="true" />
            {t('routes.restart')}
          </button>
        </div>
      )}
    </>
  );
}

export function RoutesList() {
  const { t } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  // Si se llega desde una misión o un logro del modo aventura, la flecha de volver
  // regresa allí (Rutas es una pestaña y normalmente no la tiene).
  const fromAdventure = (useLocation().state as { fromAdventure?: boolean } | null)?.fromAdventure === true;
  const [state, setState] = useState<ListState>(() => {
    const cached = getCachedRouteList();
    return cached ? { status: 'ready', routes: cached } : { status: 'loading' };
  });
  const [attempt, setAttempt] = useState(0);
  const [downloaded, setDownloaded] = useState<Set<number>>(() => new Set());
  const [progressSnapshot, setProgressSnapshot] = useState<ProgressSnapshot>(readProgressSnapshot);
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [themeFilter, setThemeFilter] = useState<RouteTheme | null>(null);
  const [showThemeFilter, setShowThemeFilter] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set());

  const handlePhotoError = (url: string) => {
    setFailedPhotos((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    const refreshDownloads = () => {
      void routeStore().all().then((records) => {
        if (active) setDownloaded(new Set(records.filter((record) => record.tiles).map((record) => record.routeId)));
      }).catch(() => {
        if (active) setDownloaded(new Set());
      });
    };
    const refreshProgress = () => setProgressSnapshot(readProgressSnapshot());
    const handleFocus = () => {
      refreshDownloads();
      refreshProgress();
    };
    refreshDownloads();
    window.addEventListener('naturemaps-route-downloads', refreshDownloads);
    window.addEventListener(ROUTE_PROGRESS_EVENT, refreshProgress);
    window.addEventListener('focus', handleFocus);
    return () => {
      active = false;
      window.removeEventListener('naturemaps-route-downloads', refreshDownloads);
      window.removeEventListener(ROUTE_PROGRESS_EVENT, refreshProgress);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const listRef = useRef<HTMLDivElement | null>(null);

  const openRoute = (route: RouteSummary) => {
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
  useEffect(() => {
    let cancelled = false;
    fetchRouteList()
      .then((routes) => {
        if (!cancelled) setState({ status: 'ready', routes });
      })
      .catch(() => {
        if (!cancelled) setState((prev) => (prev.status === 'ready' ? prev : { status: 'error' }));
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

  const { mine, recommended, accessibleRoutes } = useMemo(() => {
    const isMine = (route: RouteSummary) =>
      route.origin === 'Usuario' && user?.kind === 'user' && (route.userId === user.id || user.isAdmin === true);
    const own = orderedRoutes.filter(isMine);
    const rec = orderedRoutes.filter((route) => route.origin !== 'Usuario');
    const accessible = orderedRoutes.filter((route) => isMine(route) || route.origin !== 'Usuario');
    return { mine: own, recommended: rec, accessibleRoutes: accessible };
  }, [orderedRoutes, user]);

  const collections = useMemo(() => {
    const items: Array<{ id: string; title: string; count: number; theme?: RouteTheme; targetFilter?: CatalogFilter; photos: string[] }> = [];
    const uniquePhotos = (routes: RouteSummary[]) => [
      ...new Set(routes.map((route) => route.imageUrl).filter((url): url is string => typeof url === 'string' && url.length > 0)),
    ];
    const allPhotos = uniquePhotos(accessibleRoutes);
    if (recommended.length > 0) {
      const photos = uniquePhotos(recommended);
      items.push({
        id: 'recommended',
        title: t('routes.section.recommended'),
        count: recommended.length,
        targetFilter: 'recommended',
        photos: photos.length > 0 ? photos : allPhotos,
      });
    }
    for (const theme of ['botanica', 'cultural', 'mixta'] as const) {
      const matching = accessibleRoutes.filter((route) => route.theme === theme);
      if (matching.length > 0) {
        const photos = uniquePhotos(matching);
        items.push({
          id: theme,
          title: t(`routes.theme.${theme}`),
          count: matching.length,
          theme,
          photos: photos.length > 0 ? photos : allPhotos,
        });
      }
    }
    return items;
  }, [accessibleRoutes, recommended, t]);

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
  const visibleCatalog = useMemo(() => catalogRoutes.slice(0, visibleCount), [catalogRoutes, visibleCount]);

  const resolveRoutePhoto = (route: RouteSummary): string | null => {
    if (typeof route.imageUrl === 'string' && route.imageUrl.length > 0 && !failedPhotos.has(route.imageUrl)) {
      return route.imageUrl;
    }
    return null;
  };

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
      back={fromAdventure}
      settings={false}
      className="bg-surface text-ink"
      actions={
        <Link
          to="/rutas/nueva"
          className="route-pressable inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-catalog-teal px-4 text-small font-bold text-on-accent shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
        >
          <Plus size={16} aria-hidden="true" />
          {t('routes.create.cta')}
        </Link>
      }
    >
      <div data-testid="routes-main" className="flex min-h-[60vh] flex-1 flex-col gap-5">
        {state.status === 'loading' && (
          <>
            <p role="status" className="text-small text-muted">
              {t('routes.loading')}
            </p>
            <div data-testid="routes-loading-skeleton" aria-hidden="true" className="flex flex-col gap-5">
              <div className="flex gap-2 overflow-hidden py-1">
                {Array.from({ length: 4 }, (_, index) => (
                  <span
                    key={index}
                    className="h-9 w-20 shrink-0 animate-pulse rounded-full border border-catalog-line bg-catalog-soft/60"
                  />
                ))}
              </div>
              <div className="flex gap-2.5 overflow-hidden py-1">
                {Array.from({ length: 3 }, (_, index) => (
                  <div
                    key={index}
                    className="h-20 w-48 shrink-0 animate-pulse rounded-card border border-catalog-line/60 bg-catalog-soft/60"
                  />
                ))}
              </div>
              <div className="flex flex-col gap-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <div
                    key={index}
                    className="h-36 animate-pulse rounded-card border border-catalog-line/60 bg-catalog-soft/60"
                  />
                ))}
              </div>
            </div>
          </>
        )}
        {state.status === 'error' && (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-small font-semibold text-danger-strong">
              {t('routes.error')}
            </p>
            <button
              type="button"
              className="route-pressable rounded-full bg-catalog-teal px-4 py-2 text-small font-bold text-on-accent shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
              onClick={() => {
                invalidateRouteListCache();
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
            <span className="mb-2 grid size-16 place-items-center rounded-panel bg-catalog-soft text-catalog-dark">
              <RouteIcon size={30} aria-hidden="true" />
            </span>
            <p className="font-display text-heading font-bold text-ink">{t('routes.empty')}</p>
            <p className="max-w-[280px] text-small text-muted">{t('routes.emptyDesc')}</p>
          </div>
        )}
        {state.status === 'ready' && state.routes.length > 0 && (
          <div ref={listRef} className="flex flex-col gap-5">
          <div className="route-carousel flex gap-2 px-0.5 py-1">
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
              <div data-testid="routes-collections-carousel" className="route-carousel mt-2 flex gap-2.5 px-0.5 py-1">
                {collections.map((item, idx) => {
                  const Icon = item.theme ? themeIcon(item.theme) : Compass;
                  const active = (item.theme && themeFilter === item.theme) || (item.targetFilter && filter === item.targetFilter);
                  const collectionPhoto = pickPhoto(item.photos, idx, failedPhotos);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={Boolean(active)}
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
                      className={`route-carousel__item route-pressable flex h-20 w-48 shrink-0 items-stretch overflow-hidden rounded-card border text-left text-ink shadow-catalog-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal ${
                        active
                          ? 'border-catalog-teal bg-catalog-soft'
                          : 'route-card-hover border-catalog-line/70 bg-surface'
                      }`}
                    >
                      <span
                        data-card-media="collection"
                        className="relative w-16 shrink-0 self-stretch overflow-hidden rounded-l-card bg-catalog-soft text-catalog-dark"
                      >
                        {collectionPhoto ? (
                          <img
                            src={collectionPhoto}
                            alt=""
                            aria-hidden="true"
                            onError={() => handlePhotoError(collectionPhoto)}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span aria-hidden="true" className="grid h-full w-full place-items-center">
                            <Icon size={20} />
                          </span>
                        )}
                      </span>
                      <span className="flex min-w-0 flex-1 items-center gap-1.5 px-2.5 py-2">
                        <span className="min-w-0 flex-1">
                          <span title={item.title} className="block truncate text-small font-bold text-ink">
                            {item.title}
                          </span>
                          <span className="block text-caption tabular-nums text-muted">
                            {item.count}
                          </span>
                        </span>
                        <ChevronRight
                          size={16}
                          className="shrink-0 text-catalog-dark"
                          aria-hidden="true"
                        />
                      </span>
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
                <p className="mt-2 text-small text-muted">{t('routes.section.mineEmpty')}</p>
              ) : (
                <ul className="mt-2 flex flex-col gap-3">
                  {mine.map((route) => (
                    <li key={route.id}>
                      <RouteCard
                        route={route}
                        available={downloaded.has(route.id)}
                        photoUrl={resolveRoutePhoto(route)}
                        progress={progressSnapshot.byRoute[route.id]}
                        inProgress={isRouteInProgress(route.id, progressSnapshot.byRoute, progressSnapshot.approachingId)}
                        onPhotoError={handlePhotoError}
                        onOpen={openRoute}
                        onRestart={restartRoute}
                      />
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
                className="route-pressable route-card-hover inline-flex min-h-10 items-center gap-1.5 rounded-full border border-catalog-line bg-catalog-soft/70 px-3.5 text-small font-semibold text-catalog-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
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
              <p className="mt-2 text-small text-muted">{t('routes.empty')}</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-3">
                {visibleCatalog.map((route) => (
                  <li key={route.id}>
                    <RouteCard
                      route={route}
                      available={downloaded.has(route.id)}
                      photoUrl={resolveRoutePhoto(route)}
                      progress={progressSnapshot.byRoute[route.id]}
                      inProgress={isRouteInProgress(route.id, progressSnapshot.byRoute, progressSnapshot.approachingId)}
                      onPhotoError={handlePhotoError}
                      onOpen={openRoute}
                      onRestart={restartRoute}
                    />
                  </li>
                ))}
              </ul>
            )}
            {catalogRoutes.length > visibleCount && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + INITIAL_VISIBLE)}
                  className="route-pressable flex min-h-12 w-full items-center justify-center rounded-full bg-catalog-teal px-5 text-small font-bold text-on-accent shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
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
