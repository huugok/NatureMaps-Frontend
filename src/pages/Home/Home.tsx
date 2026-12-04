import { ArrowRight, BatteryFull, BookOpen, Flower2, MapPin, Route as RouteIcon, ScanLine, Signal, Sun, Wifi } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { repairTextEncoding } from '../../i18n/format'
import { commonNameFor, getFloweringSpecies } from '../../services/ficha'
import type { FichaListItem } from '../../services/ficha'
import { SUGGESTED_ROUTES } from './constants'

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

interface QuickLinkProps {
  to: string
  icon: LucideIcon
  label: string
  ariaLabel: string
}

function QuickLink({ to, icon: Icon, label, ariaLabel }: QuickLinkProps) {
  return (
    <Link
      to={to}
      aria-label={ariaLabel}
      className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-surface px-1.5 py-2 text-caption text-hero-ink ring-1 ring-hero-mist shadow-raised outline-none focus-visible:ring-2 focus-visible:ring-hero-teal active:scale-[0.98]"
    >
      <Icon size={14} strokeWidth={2} aria-hidden="true" className="text-hero-ink" />
      <span>{label}</span>
    </Link>
  )
}

/**
 * Inicio con aspecto de app nativa: hero verde con ubicación, clima y selector
 * de paseo/aventura, carrusel de rutas sugeridas y planta en floración destacada.
 */
export function Home() {
  const { mode, setMode, lang, t } = useApp()
  const [featuredPlants, setFeaturedPlants] = useState<FichaListItem[]>([])
  const [featuredIndex, setFeaturedIndex] = useState(0)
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
    if (featuredPlants.length < 2 || prefersReducedMotion()) return
    const interval = window.setInterval(() => {
      setFeaturedIndex((index) => (index + 1) % featuredPlants.length)
    }, 5000)
    return () => window.clearInterval(interval)
  }, [featuredPlants])

  if (!mode) return <Navigate to="/modo" replace />

  const featured = featuredPlants[featuredIndex] ?? null
  const featuredName = featured
    ? repairTextEncoding(commonNameFor(featured.names, lang) ?? featured.scientificName)
    : t('home.featuredFallback')

  const syncActiveRoute = () => {
    const container = carouselRef.current
    if (!container) return
    const cards = Array.from(container.children) as HTMLElement[]
    let nearest = 0
    let shortest = Number.POSITIVE_INFINITY
    cards.forEach((card, index) => {
      const distance = Math.abs(card.offsetLeft - container.offsetLeft - container.scrollLeft)
      if (distance < shortest) {
        shortest = distance
        nearest = index
      }
    })
    setActiveRoute(nearest)
  }

  const goToRoute = (index: number) => {
    const container = carouselRef.current
    const card = routeRefs.current[index]
    if (container && card) {
      container.scrollTo?.({
        left: card.offsetLeft - container.offsetLeft,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      })
    }
    setActiveRoute(index)
  }

  return (
    <div className="flex min-h-full flex-col bg-surface">
      <section aria-label={t('home.hero.label')} className="home-hero flex min-h-[455px] shrink-0 flex-col px-4 pb-6 pt-[calc(env(safe-area-inset-top)+var(--app-top-inset)+1.25rem)] text-on-accent">
        <div aria-hidden="true" className="flex items-center justify-between text-night">
          <span className="text-[15px] font-bold">9:41</span>
          <div className="flex items-center gap-1.5">
            <Signal size={14} strokeWidth={2.6} />
            <Wifi size={14} strokeWidth={2.6} />
            <BatteryFull size={16} strokeWidth={2} fill="currentColor" />
          </div>
        </div>

        <div className="mt-8 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-small font-semibold text-on-accent">{t('home.hero.place')}</p>
            <p className="mt-0.5 text-small text-on-accent/90">{t('home.hero.city')}</p>
          </div>
          <div role="group" aria-label={t('home.hero.modeGroup')} data-mode={mode} className="hero-segment flex shrink-0 items-center rounded-full p-1">
            <button
              type="button"
              aria-pressed={mode === 'descubridor'}
              onClick={() => setMode('descubridor')}
              className={`flex min-h-8 w-[88px] items-center rounded-full text-small outline-none focus-visible:ring-2 focus-visible:ring-on-accent ${
                mode === 'descubridor' ? 'font-semibold text-hero-ink' : 'text-on-accent'
              }`}
            >
              {t('home.hero.paseo')}
            </button>
            <button
              type="button"
              aria-pressed={mode === 'aventura'}
              onClick={() => setMode('aventura')}
              className={`flex min-h-8 w-[88px] items-center rounded-full text-small outline-none focus-visible:ring-2 focus-visible:ring-on-accent ${
                mode === 'aventura' ? 'font-semibold text-hero-ink' : 'text-on-accent'
              }`}
            >
              {t('home.hero.aventura')}
            </button>
          </div>
        </div>

        <h1 className="mt-[68px] max-w-[330px] font-display text-[38px] font-light leading-[1.08] tracking-[-0.01em] text-on-accent">
          {t('home.hero.greeting')}
        </h1>
        <div className="mt-2 flex items-end justify-between gap-3">
          <p className="max-w-[190px] text-small text-on-accent/90 text-pretty">{t('home.hero.weather')}</p>
          <span className="flex shrink-0 items-center gap-1.5 text-[20px] font-normal tabular-nums">
            <Sun size={22} strokeWidth={1.5} aria-hidden="true" />
            19°C
          </span>
        </div>
      </section>

      <section aria-label={t('home.routeCarousel')} className="mt-4">
        <h2 className="px-4 font-display text-[22px] leading-snug text-ink text-balance">{t('home.routesForYou')}</h2>
        <div
          ref={carouselRef}
          onScroll={syncActiveRoute}
          className="mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 scroll-pl-4 scroll-pr-4"
        >
          {SUGGESTED_ROUTES.map((route, index) => (
            <Link
              key={route.id}
              ref={(element) => { routeRefs.current[index] = element }}
              to="/rutas"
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
                <p className="font-display text-small font-semibold text-ink">{t(route.titleKey)}</p>
                <p className="mt-1 text-caption text-muted tabular-nums">{route.distance} · {route.duration}</p>
                <p className="text-caption text-muted">{t('home.route.stops', { count: route.stopsCount })}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {route.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-hero-mist px-2.5 py-1 text-caption font-semibold text-hero-ink">
                      {t(tag)}
                    </span>
                  ))}
                </div>
              </div>
            </Link>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-center gap-0.5" role="group" aria-label={t('home.routeDots')}>
          {SUGGESTED_ROUTES.map((route, index) => (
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

      <nav aria-label={t('home.shortcuts')} className="mt-4 flex gap-1 overflow-x-auto px-3 py-1.5 scroll-pl-3">
        <QuickLink to="/mapa" icon={MapPin} label={t('home.short.map')} ariaLabel={t('home.map')} />
        <QuickLink to="/escanear" icon={ScanLine} label={t('home.short.scan')} ariaLabel={t('home.scan')} />
        <QuickLink to="/rutas" icon={RouteIcon} label={t('home.short.routes')} ariaLabel={t('home.routes')} />
        <QuickLink to="/ficha" icon={Flower2} label={t('home.short.ficha')} ariaLabel={t('home.ficha')} />
        <QuickLink to="/descubre" icon={BookOpen} label={t('home.short.discover')} ariaLabel={t('home.discover')} />
      </nav>

      <section className="mt-5 px-4 pb-8">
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
    </div>
  )
}
