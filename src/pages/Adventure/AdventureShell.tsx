import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { AuthBackground } from '../Auth/AuthLayout'
import { BACKGROUND_STYLES } from './names'

export interface AdventureShellProps {
  title?: string
  /** Fondo aplicado como premio (id), que sustituye al turquesa. */
  background?: string | null
  back?: string | (() => void)
  actions?: ReactNode
  children: ReactNode
}

/** Pantallas del modo aventura: degradado con halos rápidos, texto blanco y cabecera propia. */
export function AdventureShell({ title, background, back, actions, children }: AdventureShellProps) {
  const { t } = useApp()
  const navigate = useNavigate()
  const style = background ? BACKGROUND_STYLES[background] : undefined
  return (
    <AuthBackground fast padded={false}>
      {style && <div aria-hidden="true" className="absolute inset-0 opacity-90" style={{ background: style }} />}
      <div className="relative flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
        {(title || back || actions) && (
          <header className="flex items-center gap-3 px-4 pt-[calc(20px+var(--app-top-inset))] pb-3">
            {back && (
              <button
                type="button"
                onClick={() => (typeof back === 'string' ? navigate(back) : back())}
                aria-label={t('common.back')}
                className="grid size-11 place-items-center rounded-full bg-white/15 transition hover:bg-white/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
            )}
            {title && <h1 className="auth-vignette min-w-0 flex-1 font-display text-title text-balance">{title}</h1>}
            {actions}
          </header>
        )}
        <div className="flex flex-1 flex-col gap-4 px-4 pb-6">{children}</div>
      </div>
    </AuthBackground>
  )
}

/** Mensaje de error con reintento, sobre el fondo del modo. */
export function AdventureError({ onRetry }: { onRetry: () => void }) {
  const { t } = useApp()
  return (
    <div role="alert" className="adv-glass mt-10 flex flex-col items-center gap-3 rounded-card p-6 text-center">
      <p className="font-bold">{t('adv.home.error')}</p>
      <button type="button" onClick={onRetry} className="rounded-full bg-white px-5 py-2.5 font-bold text-[oklch(0.45_0.09_198)] active:scale-95">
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

/** Botones del modo: blanco sólido (principal) o cristal (secundario). */
export function AdventureButton({ children, onClick, variant = 'primary', disabled, type = 'button' }: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'glass' | 'accent' | 'plain'
  disabled?: boolean
  type?: 'button' | 'submit'
}) {
  const styles = {
    primary: 'bg-white text-[oklch(0.42_0.09_198)] shadow-raised',
    glass: 'adv-glass text-white',
    accent: 'bg-accent text-on-accent',
    plain: 'bg-surface-2 text-ink',
  }[variant]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`min-h-12 rounded-full px-5 font-bold transition active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${styles}`}
    >
      {children}
    </button>
  )
}
