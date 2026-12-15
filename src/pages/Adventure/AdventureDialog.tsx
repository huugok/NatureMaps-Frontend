import { useEffect } from 'react'
import type { ReactNode } from 'react'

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
