import { Check, Eye, EyeOff, type LucideIcon } from 'lucide-react'
import { forwardRef, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { useApp } from '../../context/useApp'
import { cn } from '../../utils/cn'

// Controles en píldora de las pantallas de acceso (botón largo del Figma: 64 px de alto,
// radio 40 px y brillo interior). Campos claros sobre el degradado para que se lean bien.

interface AuthFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  icon: LucideIcon
  label: string
  hint?: string
  /** Error de este campo: lo marca como inválido y lo explica debajo. */
  error?: string | null
  /** Para la contraseña: añade el botón de mostrar/ocultar. */
  revealable?: boolean
}

export function AuthField({ icon: Icon, label, hint, error, revealable, type = 'text', ...input }: AuthFieldProps) {
  const { t } = useApp()
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined
  const [visible, setVisible] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className={cn(
          'flex min-h-16 items-center gap-3 rounded-[40px] bg-white/90 py-2 pr-3 pl-2 text-catalog-dark shadow-[inset_0_4px_4px_rgb(255_255_255/0.4),0_6px_20px_-8px_rgb(0_40_45/0.35)] focus-within:ring-2',
          error ? 'ring-3 ring-danger-strong focus-within:ring-danger-strong' : 'focus-within:ring-white',
        )}
      >
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-catalog-soft">
          <Icon size={19} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <label htmlFor={id} className="text-[14px] leading-tight font-bold tracking-wide uppercase">
            {label}
          </label>
          <input
            id={id}
            type={revealable && visible ? 'text' : type}
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            className="min-w-0 border-none bg-transparent p-0 text-ink outline-none placeholder:text-muted-2"
            {...input}
          />
        </div>
        {revealable && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
            aria-pressed={visible}
            className="grid size-12 shrink-0 place-items-center rounded-full transition hover:bg-catalog-soft"
          >
            {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} className="mx-3 self-start rounded-full bg-white px-4 py-1.5 text-[16px] font-bold text-danger-strong shadow-float">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="auth-vignette px-5 text-[16px] font-bold text-white">
          {hint}
        </p>
      )}
    </div>
  )
}

interface AuthButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'solid' | 'glass'
  children: ReactNode
}

/** `solid`: acción principal (blanco, texto oscuro). `glass`: secundaria, translúcida como en Figma. */
export function AuthButton({ variant = 'solid', className, children, type = 'button', ...rest }: AuthButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'flex min-h-16 w-full items-center justify-center gap-2 rounded-[40px] px-6 text-[19px] font-bold transition active:scale-[0.98] disabled:opacity-60',
        variant === 'solid'
          ? 'bg-white text-catalog-dark shadow-[0_8px_24px_-10px_rgb(0_40_45/0.5)] hover:bg-white/95'
          : 'border border-white/25 bg-white/10 text-white shadow-[inset_0_4px_4px_rgb(255_255_255/0.1)] hover:bg-white/20',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** Mensaje de error del formulario: lo anuncia el lector de pantalla. */
export function AuthError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-panel bg-white px-5 py-3 text-[16px] font-bold text-danger-strong shadow-float">
      {message}
    </p>
  )
}

interface AuthCheckboxProps {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Texto de la casilla: es también su nombre accesible. */
  children: ReactNode
  hint?: string
  /** Error de la casilla: la marca como inválida y lo explica debajo. */
  error?: string | null
}

/**
 * Casilla en píldora de las pantallas de acceso: círculo de 48 px que se rellena de blanco
 * al marcarla. El `<input>` real queda oculto pero accesible y recibe el foco.
 */
export const AuthCheckbox = forwardRef<HTMLInputElement, AuthCheckboxProps>(function AuthCheckbox(
  { checked, onChange, children, hint, error },
  ref,
) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="flex flex-col gap-1.5">
      <label
        className={cn(
          'flex min-h-16 cursor-pointer items-center gap-3 rounded-[40px] border border-white/25 bg-white/10 py-2 pr-5 pl-2 shadow-[inset_0_4px_4px_rgb(255_255_255/0.1)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-white',
          error && 'ring-3 ring-danger-strong',
        )}
      >
        <input
          ref={ref}
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-full border-2 border-white/70 text-transparent transition peer-checked:border-white peer-checked:bg-white peer-checked:text-catalog-dark"
        >
          <Check size={22} strokeWidth={3} />
        </span>
        <span className="flex flex-col">
          <span className="font-bold">{children}</span>
          {hint && <span className="text-[16px] leading-snug font-bold text-white">{hint}</span>}
        </span>
      </label>
      {error && (
        <p id={errorId} className="mx-3 self-start rounded-full bg-white px-4 py-1.5 text-[16px] font-bold text-danger-strong shadow-float">
          {error}
        </p>
      )}
    </div>
  )
})
