import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { BackgroundScene } from './BackgroundScenes'
import { BACKGROUND_STYLES } from './names'
import { SeedCounter } from './SeedCounter'

export interface AdventureShellProps {
  title?: string
  /** Fondo aplicado como premio (id), que sustituye al degradado verde. */
  background?: string | null
  back?: string | (() => void)
  actions?: ReactNode
  children: ReactNode
}

const LEAVES = [
  { size: 140, style: { right: -40, top: 150, transform: 'rotate(35deg)', opacity: 0.14 }, fill: '#2E8B3E' },
  { size: 170, style: { left: -70, top: 520, transform: 'rotate(-30deg)', opacity: 0.12 }, fill: '#2E8B3E' },
  { size: 150, style: { right: -50, top: 900, transform: 'rotate(-70deg)', opacity: 0.12 }, fill: '#1F7A6E' },
]

/** Fondo del modo aventura: degradado verde hierba, halos rápidos y siluetas de hojas. */
function AdventureBackground({ background, children }: { background?: string | null; children: ReactNode }) {
  const style = background ? BACKGROUND_STYLES[background] : undefined
  return (
    <div className="adv-bg relative flex min-h-full flex-col overflow-hidden">
      {style && <div aria-hidden="true" className="absolute inset-0" style={{ background: style }} />}
      <div aria-hidden="true" className="auth-halo auth-halo--fast adv-halo">
        <span className="auth-halo__blob auth-halo__blob--1" />
        <span className="auth-halo__blob auth-halo__blob--2" />
        <span className="auth-halo__blob auth-halo__blob--3" />
        <span className="auth-halo__blob auth-halo__blob--4" />
      </div>
      {LEAVES.map((leaf, index) => (
        <svg key={index} aria-hidden="true" width={leaf.size} height={leaf.size} viewBox="0 0 24 24" className="pointer-events-none absolute" style={leaf.style}>
          <path d="M12 2C5 7 3 14 6 22c9-3 13-10 6-20z" fill={leaf.fill} />
          <path d="M12 3 7 21" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="0.6" fill="none" />
        </svg>
      ))}
      <BackgroundScene background={background} />
      <div className="relative flex flex-1 flex-col">{children}</div>
    </div>
  )
}

/** Pantallas del modo aventura: fondo verde, texto oscuro y cabecera propia. */
export function AdventureShell({ title, background, back, actions, children }: AdventureShellProps) {
  const { t } = useApp()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Dentro de las pestañas el hueco bajo la barra inferior es parte del fondo verde (si no, queda una franja blanca).
  const withNav = pathname !== '/aventura' && pathname !== '/aventura/datos'
  return (
    <AdventureBackground background={background}>
      <SeedCounter />
      <div className="relative flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
        {(title || back || actions) && (
          <header className="flex items-center gap-3 px-4 pt-[calc(20px+var(--app-top-inset))] pb-3">
            {back && (
              <button
                type="button"
                onClick={() => (typeof back === 'string' ? navigate(back) : back())}
                aria-label={t('common.back')}
                className="grid size-11 place-items-center rounded-full adv-icon-btn transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C]"
              >
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
            )}
            {title && <h1 className="min-w-0 flex-1 pr-20 font-display text-title font-light text-balance text-[#0B4F52]">{title}</h1>}
            {actions}
          </header>
        )}
        <div className={`flex flex-1 flex-col gap-4 px-4 ${withNav ? 'pb-48' : 'pb-6'}`}>{children}</div>
      </div>
    </AdventureBackground>
  )
}

/** Hueco de carga mientras llega el estado por primera vez: tarjetas en gris que laten. */
export function AdventureLoading({ rows = 3 }: { rows?: number }) {
  const { t } = useApp()
  return (
    <div role="status" aria-label={t('common.loading')} className="flex flex-col gap-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="adv-glass flex animate-pulse flex-col gap-3 rounded-card p-4">
          <div className="h-4 w-2/5 rounded-full bg-[#0B4F52]/15" />
          <div className="h-3 w-full rounded-full bg-[#0B4F52]/10" />
          <div className="h-3 w-3/4 rounded-full bg-[#0B4F52]/10" />
        </div>
      ))}
    </div>
  )
}

/** Mensaje de error con reintento, sobre el fondo del modo. */
export function AdventureError({ onRetry }: { onRetry: () => void }) {
  const { t } = useApp()
  return (
    <div role="alert" className="adv-glass mt-10 flex flex-col items-center gap-3 rounded-card p-6 text-center">
      <p className="font-bold">{t('adv.home.error')}</p>
      <button type="button" onClick={onRetry} className="rounded-full bg-[#29A5AA] px-5 py-2.5 font-bold text-white active:scale-95">
        {t('adv.home.retry')}
      </button>
    </div>
  )
}

export interface DialogProps {
  title: string
  children?: ReactNode
  onClose: () => void
  actions: ReactNode
}

/** Diálogo modal sencillo (confirmar premio, detalle de logro). */
export function AdventureDialog({ title, children, onClose, actions }: DialogProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[1300] grid place-items-end bg-black/45 p-4 sm:place-items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-sm rounded-card bg-surface p-5 text-ink shadow-raised"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="font-display text-heading">{title}</h2>
        {children && <div className="mt-3 flex flex-col gap-3 text-small">{children}</div>}
        <div className="mt-5 flex flex-col gap-2">{actions}</div>
      </div>
    </div>
  )
}

/** Botones del modo: turquesa sólido (principal) o tarjeta blanca (secundario). */
export function AdventureButton({ children, onClick, variant = 'primary', disabled, type = 'button' }: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'glass' | 'accent' | 'plain'
  disabled?: boolean
  type?: 'button' | 'submit'
}) {
  const styles = {
    primary: 'bg-[#29A5AA] text-white shadow-raised',
    glass: 'adv-glass text-[#0B4F52]',
    accent: 'bg-accent text-on-accent',
    plain: 'bg-surface-2 text-ink',
  }[variant]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`min-h-12 rounded-full px-5 font-bold transition active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C] ${styles}`}
    >
      {children}
    </button>
  )
}
