import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import logo from '../../assets/logo-naturemaps.svg'
import { useApp } from '../../context/useApp'

/**
 * Fondo de las pantallas de acceso, con el estilo del Figma de alta fidelidad (INICIO y
 * MODE SELECTION): degradado turquesa con texto blanco y halos de luz que se mueven
 * despacio. En Figma es un shader animado (WebGPU); aquí se imita con CSS (manchas
 * difuminadas que se desplazan) para que funcione en cualquier móvil. Con «reducir
 * movimiento» activado los halos se quedan quietos.
 */
export function AuthBackground({ children, fast = false, padded = true }: {
  children: ReactNode
  /** Halos más rápidos (modo aventura). */
  fast?: boolean
  /** Márgenes de las pantallas de acceso; las pantallas con cabecera propia lo quitan. */
  padded?: boolean
}) {
  return (
    <div className="relative flex min-h-full flex-col overflow-hidden auth-bg text-white">
      {/* Halos del degradado animado del diseño. */}
      <div aria-hidden="true" className={fast ? 'auth-halo auth-halo--fast' : 'auth-halo'}>
        <span className="auth-halo__blob auth-halo__blob--1" />
        <span className="auth-halo__blob auth-halo__blob--2" />
        <span className="auth-halo__blob auth-halo__blob--3" />
        <span className="auth-halo__blob auth-halo__blob--4" />
      </div>
      <div className={padded ? 'relative flex flex-1 flex-col px-6 pt-[calc(28px+var(--app-top-inset)+env(safe-area-inset-top))] pb-[calc(32px+env(safe-area-inset-bottom))]' : 'relative flex flex-1 flex-col'}>
        {children}
      </div>
    </div>
  )
}

export function AuthLogo({ size = 'md' }: { size?: 'md' | 'sm' }) {
  const width = size === 'md' ? 56 : 40
  return <img src={logo} alt="NatureMaps" width={width} height={Math.round((width * 32) / 56)} />
}

export function AuthHeading({ title, subtitle, size = 'md' }: { title: string; subtitle?: string; size?: 'lg' | 'md' }) {
  return (
    <div className="auth-vignette flex flex-col gap-2">
      <h1 className={size === 'lg' ? 'font-display text-[40px] leading-[1.05] font-light text-balance' : 'font-display text-[34px] leading-[1.1] font-light text-balance'}>
        {title}
      </h1>
      {subtitle && <p className="text-[18px] leading-snug font-bold text-white text-pretty">{subtitle}</p>}
    </div>
  )
}

export interface AuthLayoutProps {
  title: string
  subtitle?: string
  /** Muestra la flecha de volver. */
  onBack?: () => void
  children: ReactNode
}

/** Formularios de acceso: logo arriba, titular y controles en píldora abajo. */
export function AuthLayout({ title, subtitle, onBack, children }: AuthLayoutProps) {
  const { t } = useApp()
  return (
    <AuthBackground>
      <div className="relative flex h-12 items-center justify-center">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={t('common.back')}
            className="absolute left-0 grid size-12 place-items-center rounded-full bg-white/10 shadow-[inset_0_4px_4px_rgb(255_255_255/0.1)] transition hover:bg-white/20 active:scale-95"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        )}
        <AuthLogo />
      </div>
      <div className="mt-auto pt-10">
        <AuthHeading title={title} subtitle={subtitle} />
      </div>
      <div className="mt-8 flex flex-col gap-4">{children}</div>
    </AuthBackground>
  )
}
