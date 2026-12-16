import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Gamepad2,
  Heart,
  Moon,
  ScanLine,
  Sun,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { NatureMapsMark } from '../../components/ui/NatureMapsMark'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import type { Mode } from '../../types'
import { introSeen } from '../Adventure'
import { formatDistance, formatDuration, languageLocale, repairTextEncoding } from '../../i18n/format'
import type { StringKey } from '../../i18n/strings'
import { commonNameFor, getFloweringSpecies } from '../../services/ficha'
import type { FichaListItem } from '../../services/ficha'
import { isPermissionEnabled } from '../../services/permissionPreferences'
import { fetchRouteList } from '../../services/routes'
import type { RouteSummary } from '../../services/routes'
import { fetchPlaceLabel, fetchWeather, RUZAFA_COORDS } from '../../services/weather'
import type { Coordinates, CurrentWeather, WeatherKind } from '../../services/weather'
import type { Language } from '../../types/language'
import { SUGGESTED_ROUTES } from './constants'

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function formatHeroDate(lang: Language, now = new Date()): string {
  const formatted = new Intl.DateTimeFormat(languageLocale(lang), {
    weekday: 'long',
    day: 'numeric',
  }).format(now)
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

const WEATHER_UI: Record<WeatherKind, { icon: LucideIcon; textKey: StringKey }> = {
  'clear-day': { icon: Sun, textKey: 'home.hero.weather.clear' },
  'clear-night': { icon: Moon, textKey: 'home.hero.weather.clearNight' },
  'partly-cloudy-day': { icon: CloudSun, textKey: 'home.hero.weather.partlyCloudy' },
  'partly-cloudy-night': { icon: CloudMoon, textKey: 'home.hero.weather.partlyCloudy' },
  cloudy: { icon: Cloud, textKey: 'home.hero.weather.cloudy' },
  fog: { icon: CloudFog, textKey: 'home.hero.weather.fog' },
  drizzle: { icon: CloudDrizzle, textKey: 'home.hero.weather.rain' },
  rain: { icon: CloudRain, textKey: 'home.hero.weather.rain' },
  snow: { icon: CloudSnow, textKey: 'home.hero.weather.snow' },
  storm: { icon: CloudLightning, textKey: 'home.hero.weather.storm' },
}

const ROUTE_THEME_KEY: Record<RouteSummary['theme'], StringKey> = {
  botanica: 'routes.theme.botanica',
  cultural: 'routes.theme.cultural',
  mixta: 'routes.theme.mixta',
  sponsor: 'routes.theme.sponsor',
}

const ROUTE_SHAPE_KEY: Record<RouteSummary['shape'], StringKey> = {
  circular: 'routes.shape.circular',
  lineal: 'routes.shape.lineal',
}

interface HomeRouteCard {
  id: string
  to: string
  title: string
  image: string
  distance: string
  duration: string
  stopsCount: number
  tags: string[]
}

interface QuickLinkProps {
  to: string
  icon: LucideIcon
  label: string
  ariaLabel: string
  className?: string
}

function QuickLink({ to, icon: Icon, label, ariaLabel, className = '' }: QuickLinkProps) {
  return (
    <Link
      to={to}
      aria-label={ariaLabel}
      className={`home-pill-relief flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-2 text-small font-semibold text-ink transition-[transform,box-shadow,background] outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal active:scale-[0.98] ${className}`}
    >
      <Icon size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-catalog-dark" />
      <span className="truncate">{label}</span>
    </Link>
  )
}

/**
 * Inicio con aspecto de app nativa: hero verde con ubicación, clima en vivo y
 * selector paseo/aventura, carrusel de rutas reales y planta en floración.
 */
export function Home() {
  const { mode, setMode, lang, t } = useApp()
  const { choosingMode, endModeChoice, rememberMode } = useAuth()
  const [picked, setPicked] = useState<Mode | null>(null)
  const pickTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(pickTimer.current), [])
  const chooseMode = (next: Mode) => {
    if (picked) return
    const commit = () => {
      setMode(next)
      rememberMode(next)
      endModeChoice()
      setPicked(null)
    }
    if (!choosingMode || prefersReducedMotion()) return commit()
    setPicked(next)
    pickTimer.current = window.setTimeout(commit, 380)
  }
  const [featuredPlants, setFeaturedPlants] = useState<FichaListItem[]>([])
  const [featuredIndex, setFeaturedIndex] = useState(0)
  const [realRoutes, setRealRoutes] = useState<RouteSummary[]>([])
  const [coords, setCoords] = useState<Coordinates>(RUZAFA_COORDS)
  const [hasDeviceLocation, setHasDeviceLocation] = useState(false)
  const [placeLabel, setPlaceLabel] = useState<string | null>(null)
  const [weather, setWeather] = useState<CurrentWeather | null>(null)
  const [activeRoute, setActiveRoute] = useState(0)
  const carouselRef = useRef<HTMLDivElement>(null)
  const routeRefs = useRef<Array<HTMLAnchorElement | null>>([])

  useEffect(() => {
    let cancelled = false
    getFloweringSpecies(new Date().getMonth() + 1, lang)
      .then((items) => {
        if (!cancelled) {
          setFeaturedPlants(items)
          setFeaturedIndex(0)
        }
      })
      .catch(() => { if (!cancelled) setFeaturedPlants([]) })
    return () => { cancelled = true }
  }, [lang])

  useEffect(() => {
    const controller = new AbortController()
    fetchRouteList(controller.signal)
      .then((routes) => {
        if (!controller.signal.aborted && Array.isArray(routes)) {
          setRealRoutes(routes)
        }
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!isPermissionEnabled('geolocation')) return
    if (typeof navigator === 'undefined' || !navigator.geolocation?.getCurrentPosition) return
    let active = true
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!active) return
        setCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        })
        setHasDeviceLocation(true)
      },
      () => undefined,
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 },
    )
    return () => { active = false }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetchWeather(coords, controller.signal)
      .then((current) => {
        if (!controller.signal.aborted && current) {
          setWeather(current)
        }
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [coords])

  useEffect(() => {
    if (!hasDeviceLocation) return
    const controller = new AbortController()
    fetchPlaceLabel(coords, lang, controller.signal)
      .then((label) => {
        if (!controller.signal.aborted && label) {
          setPlaceLabel(label)
        }
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [hasDeviceLocation, coords, lang])

  useEffect(() => {
    if (featuredPlants.length < 2 || prefersReducedMotion()) return
    const interval = window.setInterval(() => {
      setFeaturedIndex((index) => (index + 1) % featuredPlants.length)
    }, 5000)
    return () => window.clearInterval(interval)
  }, [featuredPlants])

  const routeCards = useMemo<HomeRouteCard[]>(() => {
    if (realRoutes.length > 0) {
      const ordered = mode === 'aventura'
        ? [...realRoutes].sort((a, b) => {
            const aAdventure = a.theme === 'botanica' || a.theme === 'mixta' ? 1 : 0
            const bAdventure = b.theme === 'botanica' || b.theme === 'mixta' ? 1 : 0
            return bAdventure - aAdventure || b.distanceMeters - a.distanceMeters
          })
        : realRoutes

      return ordered.slice(0, 3).map((route, index) => ({
        id: String(route.id),
        to: `/rutas/${route.id}`,
        title: route.name,
        image: SUGGESTED_ROUTES[index % SUGGESTED_ROUTES.length].image,
        distance: formatDistance(route.distanceMeters, lang),
        duration: formatDuration(route.durationSeconds, lang),
        stopsCount: route.stopsCount,
        tags: [t(ROUTE_THEME_KEY[route.theme]), t(ROUTE_SHAPE_KEY[route.shape])],
      }))
    }

    return SUGGESTED_ROUTES.map((route) => ({
      id: route.id,
      to: '/rutas',
      title: t(route.titleKey),
      image: route.image,
      distance: route.distance,
      duration: route.duration,
      stopsCount: route.stopsCount,
      tags: route.tags.map((tag) => t(tag)),
    }))
  }, [realRoutes, mode, lang, t])

  if (!mode) return <Navigate to="/modo" replace />
  if (mode === 'aventura' && !choosingMode) return <Navigate to={introSeen() ? '/aventura/juego' : '/aventura'} replace />

  // Este componente es el inicio de Paseo. Durante la elección de modo conserva
  // el diseño azul; al confirmar Aventura se navega a AdventureHome.
  const isAdventure = mode === 'aventura' && !choosingMode
  const heroText = isAdventure ? 'text-[#144c34]' : 'text-on-accent'
  const heroSubtext = isAdventure ? 'text-[#144c34]/85' : 'text-on-accent/90'
  const featured = featuredPlants[featuredIndex] ?? null
  const featuredName = featured
    ? repairTextEncoding(commonNameFor(featured.names, lang) ?? featured.scientificName)
    : t('home.featuredFallback')

  const weatherUi = weather ? WEATHER_UI[weather.kind] : null
  const WeatherIcon = weatherUi ? weatherUi.icon : Sun
  const weatherText = weatherUi ? t(weatherUi.textKey) : t('home.hero.weather')
  const weatherTemp = weather ? `${Math.round(weather.temperatureC)}°C` : '—°C'
  const heroDate = formatHeroDate(lang)

  const syncActiveRoute = () => {
    const container = carouselRef.current
    if (!container) return
    const cards = Array.from(container.children) as HTMLElement[]
    if (cards.length <= 1) {
      setActiveRoute(0)
      return
    }
    const maxScroll = container.scrollWidth - container.clientWidth
    if (maxScroll <= 0) {
      setActiveRoute(0)
      return
    }
    const progress = Math.min(1, Math.max(0, container.scrollLeft / maxScroll))
    setActiveRoute(Math.round(progress * (cards.length - 1)))
  }

  const goToRoute = (index: number) => {
    const container = carouselRef.current
    if (container && routeCards.length > 1) {
      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth)
      const left = (index / (routeCards.length - 1)) * maxScroll
      container.scrollTo?.({
        left,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      })
    }
    setActiveRoute(index)
  }

  return (
    <div className="flex min-h-full flex-col bg-surface">
      <section
        aria-label={t('home.hero.label')}
        data-mode={mode}
        className={`home-hero flex min-h-[395px] shrink-0 flex-col px-4 pb-10 pt-[calc(env(safe-area-inset-top)+var(--app-top-inset)+1.25rem)] ${heroText}`}
      >
        <div aria-hidden="true" className="home-hero-fade" />
        <div className="mt-1 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-small font-semibold ${heroText}`}>{heroDate}</p>
            <p className={`mt-0.5 text-small ${heroSubtext}`}>{placeLabel ?? t('home.hero.city')}</p>
          </div>
          <div role="group" aria-label={t('home.hero.modeGroup')} data-mode={picked ?? (choosingMode ? 'none' : mode)} className="hero-segment flex shrink-0 items-center rounded-full p-1">
            <button
              type="button"
              aria-pressed={picked ? picked === 'descubridor' : !choosingMode && mode === 'descubridor'}
              onClick={() => chooseMode('descubridor')}
              className={`flex min-h-8 w-[88px] items-center rounded-full text-small outline-none focus-visible:ring-2 focus-visible:ring-on-accent ${
                (picked ? picked === 'descubridor' : !choosingMode && mode === 'descubridor') ? 'font-semibold text-hero-ink' : heroSubtext
              }`}
            >
              {t('home.hero.paseo')}
            </button>
            <button
              type="button"
              aria-pressed={picked === 'aventura' || (!choosingMode && mode === 'aventura')}
              onClick={() => chooseMode('aventura')}
              className={`flex min-h-8 w-[88px] items-center rounded-full text-small outline-none focus-visible:ring-2 focus-visible:ring-on-accent ${
                (picked ? picked === 'aventura' : !choosingMode && mode === 'aventura') ? 'font-semibold text-[#144c34]' : heroSubtext
              }`}
            >
              {t('home.hero.aventura')}
            </button>
          </div>
        </div>

        <h1 className={`mt-12 max-w-[330px] font-display text-[38px] font-light leading-[1.08] tracking-[-0.01em] ${heroText}`}>
          {isAdventure ? t('home.hero.greeting.aventura') : t('home.hero.greeting')}
        </h1>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <p className={`max-w-[200px] text-small text-pretty ${heroSubtext}`}>{weatherText}</p>
          <span className="flex shrink-0 items-center gap-1.5 text-[20px] font-normal tabular-nums">
            <WeatherIcon size={22} strokeWidth={1.5} aria-hidden="true" />
            {weatherTemp}
          </span>
        </div>
      </section>

      {mode === 'aventura' && (
        <section aria-label={t('home.aventura.badge')} className="mt-4 px-4">
          <div className="rounded-panel bg-[#eefbe0] p-4 ring-1 ring-[#144c34]/12">
            <div className="flex items-center gap-2 text-[#144c34]">
              <Compass size={16} strokeWidth={2} aria-hidden="true" />
              <span className="text-caption font-semibold uppercase tracking-wide">{t('home.aventura.badge')}</span>
            </div>
            <p className="mt-1.5 font-display text-heading text-ink">{t('home.aventura.title')}</p>
            <p className="mt-1 text-small text-muted text-pretty">{t('home.aventura.desc')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                to="/escanear"
                className="inline-flex min-h-10 items-center gap-2 rounded-full bg-hero-teal px-4 py-2 text-small font-semibold text-on-accent shadow-raised outline-none focus-visible:ring-2 focus-visible:ring-hero-ink active:scale-[0.98]"
              >
                <ScanLine size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t('home.aventura.cta')}</span>
              </Link>
              <button
                type="button"
                onClick={() => chooseMode('aventura')}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-surface px-4 py-2 text-small font-semibold text-hero-ink ring-1 ring-hero-teal shadow-raised outline-none focus-visible:ring-2 focus-visible:ring-hero-ink active:scale-[0.98]"
              >
                <Gamepad2 size={16} strokeWidth={2} aria-hidden="true" />
                <span>{t('home.aventura.play')}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      <section aria-label={t('home.routeCarousel')} className="mt-4">
        <h2 className="px-4 font-display text-[22px] leading-snug text-ink text-balance">
          {isAdventure ? t('home.routesForYou.aventura') : t('home.routesForYou')}
        </h2>
        <div
          ref={carouselRef}
          onScroll={syncActiveRoute}
          className="mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 scroll-pl-4 scroll-pr-4"
        >
          {routeCards.map((route, index) => (
            <Link
              key={route.id}
              ref={(element) => { routeRefs.current[index] = element }}
              to={route.to}
              className="group w-[180px] shrink-0 snap-start overflow-hidden rounded-panel bg-surface shadow-raised outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <div className="h-[105px] overflow-hidden">
                <img
                  src={route.image}
                  alt=""
                  className="size-full object-cover ring-1 ring-inset ring-black/10 transition-transform group-hover:scale-105"
                />
              </div>
              <div className="px-3 pb-3 pt-2.5">
                <p className="font-display text-small font-semibold text-ink line-clamp-2">{route.title}</p>
                <p className="mt-1 text-caption text-muted tabular-nums">{route.distance} · {route.duration}</p>
                <p className="text-caption text-muted">{t('home.route.stops', { count: route.stopsCount })}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {route.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-hero-mist px-2.5 py-1 text-caption font-semibold text-hero-ink">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </Link>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-center gap-0.5" role="group" aria-label={t('home.routeDots')}>
          {routeCards.map((route, index) => (
            <button
              key={route.id}
              type="button"
              aria-label={t('home.goToRoute', { index: index + 1 })}
              aria-current={index === activeRoute ? 'true' : undefined}
              onClick={() => goToRoute(index)}
              className="grid size-8 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-hero-teal"
            >
              <span className={`size-2.5 rounded-full transition-colors ${index === activeRoute ? 'bg-hero-teal' : 'bg-hero-mist'}`} />
            </button>
          ))}
        </div>
      </section>

      <section className="mt-5 px-4">
        <Link
          to="/floracion"
          aria-label={t('home.featuredAria')}
          className="group relative block h-[200px] overflow-hidden rounded-panel bg-night shadow-raised outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <img
            key={featured?.id ?? 'fallback'}
            src={featured?.image?.url ?? '/images/home/featured.jpg'}
            alt=""
            className="absolute inset-0 size-full object-cover ring-1 ring-inset ring-black/10 transition-transform group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-night/50" />
          <div className="absolute inset-x-0 top-0 p-4">
            <p className="font-display text-small text-on-accent/90">{t('home.featuredPlant')}</p>
            <p className="mt-0.5 font-display text-heading text-on-accent text-balance">{featuredName}</p>
          </div>
          <span className="absolute right-4 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-warm text-night">
            <ArrowRight size={20} strokeWidth={2.4} aria-hidden="true" />
          </span>
        </Link>
      </section>

      <nav aria-label={t('home.shortcuts')} className="mt-5 grid grid-cols-2 gap-2.5 px-4 pb-2">
        <QuickLink to="/catalogo" icon={BookMarked} label={t('search.title')} ariaLabel={t('search.title')} />
        <QuickLink to="/descubre" icon={BookOpen} label={t('home.short.discover')} ariaLabel={t('home.discover')} />
        <QuickLink
          to="/guardados"
          icon={Heart}
          label={t('home.short.saved')}
          ariaLabel={t('home.short.saved')}
          className="col-span-2"
        />
      </nav>

      <div aria-hidden="true" className="flex justify-center pt-4 pb-2">
        <NatureMapsMark size={38} className="text-catalog-line" />
      </div>
    </div>
  )
}
