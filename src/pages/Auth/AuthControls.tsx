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
  const describedBy = [error ? errorId : null, !error && hint ? hintId : null].filter(Boolean).join(' ') || undefined
  const [visible, setVisible] = useState(false)
  return (
    <div className="flex flex-col gap-1">
      <div
        className={cn(
          'flex min-h-16 items-center gap-3 rounded-[40px] bg-white/90 py-2 pr-3 pl-2 text-catalog-dark shadow-[inset_0_4px_4px_rgb(255_255_255/0.4),0_6px_20px_-8px_rgb(0_40_45/0.35)] focus-within:ring-2 focus-within:ring-white',
        )}
      >
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-catalog-soft">
          <Icon size={19} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-1">
            <label htmlFor={id} className="text-[14px] leading-tight font-bold tracking-wide uppercase">
              {label}
            </label>
            {error && (
              <span aria-hidden="true" className="text-[14px] leading-tight font-bold text-danger-strong">
                *
              </span>
            )}
          </div>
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
      {error ? (
        <p className="auth-vignette flex items-baseline gap-1 px-4 text-[13px] leading-snug font-medium text-rose-100">
          <span aria-hidden="true" className="font-bold text-rose-200">*</span>
          <span id={errorId}>{error}</span>
        </p>
      ) : (
        hint && (
          <p id={hintId} className="auth-vignette px-4 text-[13px] leading-snug font-medium text-white/85">
            {hint}
          </p>
        )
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
    <p
      role="alert"
      className="auth-vignette flex items-baseline gap-1.5 rounded-2xl border border-rose-200/35 bg-white/10 px-4 py-2.5 text-[13.5px] leading-snug font-medium text-rose-100"
    >
      <span aria-hidden="true" className="font-bold text-rose-200">
        *
      </span>
      <span>{message}</span>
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
 * Casilla de confirmación de las pantallas de acceso: cuadrado redondeado compacto de 20 px
 * con estética translúcida. El `<input>` real queda oculto pero accesible y recibe el foco.
 */
export const AuthCheckbox = forwardRef<HTMLInputElement, AuthCheckboxProps>(function AuthCheckbox(
  { checked, onChange, children, hint, error },
  ref,
) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="flex flex-col gap-1">
      <label
        className={cn(
          'flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border border-white/25 bg-white/10 px-3.5 py-2.5 shadow-[inset_0_2px_4px_rgb(255_255_255/0.1)] transition hover:bg-white/15 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-white',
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
          className={cn(
            'mt-0.5 grid size-5 shrink-0 place-items-center rounded-[6px] border-2 text-transparent transition peer-checked:border-white peer-checked:bg-white peer-checked:text-catalog-dark',
            error ? 'border-rose-200' : 'border-white/75',
          )}
        >
          <Check size={14} strokeWidth={3} />
        </span>
        <span className="flex flex-col gap-0.5 text-[14px] leading-snug">
          <span className="font-semibold text-white">
            {children}
            {error && (
              <span aria-hidden="true" className="ml-1 font-bold text-rose-200">
                *
              </span>
            )}
          </span>
          {hint && <span className="text-[12.5px] leading-snug text-white/85">{hint}</span>}
        </span>
      </label>
      {error && (
        <p className="auth-vignette flex items-baseline gap-1 px-3.5 text-[13px] leading-snug font-medium text-rose-100">
          <span aria-hidden="true" className="font-bold text-rose-200">*</span>
          <span id={errorId}>{error}</span>
        </p>
      )}
    </div>
  )
})
