import { ArrowLeft, GraduationCap, type LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { emailDomainOf } from '../../services/auth'
import { cn } from '../../utils/cn'

export interface TeacherHeaderProps {
  title: string
  subtitle?: string
  backTo?: string
  onBack?: () => void
  badgeText?: string
  actions?: ReactNode
}

/**
 * Cabecera común del Panel del Profesor y sus subpantallas (NM-31).
 * Aurora turquesa (.home-hero) + controles liquid glass de 44×44px mínimo
 * y badge «Docente: @edu.gva.es».
 */
export function TeacherHeader({
  title,
  subtitle,
  backTo,
  onBack,
  badgeText,
  actions,
}: TeacherHeaderProps) {
  const { t } = useApp()
  const { user } = useAuth()
  const navigate = useNavigate()
  const domain = user ? emailDomainOf(user.email) : '@edu.gva.es'
  const badge = badgeText ?? t('teacher.badge', { domain })

  return (
    <header className="home-hero shrink-0 px-4 pt-[calc(env(safe-area-inset-top)+var(--app-top-inset)+1.1rem)] pb-11 text-on-accent">
      <div aria-hidden="true" className="home-hero-fade" />
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {(backTo || onBack) && (
            <button
              type="button"
              onClick={onBack ?? (() => navigate(backTo!))}
              aria-label={t('common.back')}
              className="edu-hero-glass edu-pressable grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ArrowLeft size={19} aria-hidden="true" />
            </button>
          )}
          <span
            data-testid="teacher-domain-badge"
            className="edu-hero-glass inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-caption font-bold tracking-wide"
          >
            <GraduationCap size={14} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{badge}</span>
          </span>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>

      <div className="mt-5">
        <h1 className="font-display text-[30px] leading-[1.12] font-light tracking-[-0.01em] text-on-accent text-balance break-words">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 max-w-[60ch] text-small font-medium text-on-accent/90 text-pretty">
            {subtitle}
          </p>
        )}
      </div>
    </header>
  )
}

export interface EduButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'glass' | 'ghost'
  size?: 'md' | 'sm'
  block?: boolean
  icon?: LucideIcon
  to?: string
  children: ReactNode
}

/**
 * Botón en cápsula liquid glass con hit-area ≥ 44px, press `scale(0.96)`,
 * padding óptico cuando lleva icono y foco accesible neutro.
 */
export function EduButton({
  variant = 'primary',
  size = 'md',
  block,
  icon: Icon,
  to,
  className,
  children,
  onClick,
  ...rest
}: EduButtonProps) {
  const small = size === 'sm'
  const paddingCls = small
    ? Icon ? 'min-h-11 py-2 pl-3.5 pr-4 text-small' : 'min-h-11 px-4 py-2 text-small'
    : Icon ? 'min-h-12 py-3 pl-4 pr-5 text-body' : 'min-h-12 px-5 py-3 text-body'

  const cls = cn(
    'edu-pressable inline-flex items-center justify-center gap-2 rounded-full font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:pointer-events-none disabled:opacity-45',
    variant === 'primary' && 'edu-btn-primary',
    variant === 'glass' && 'edu-btn-glass',
    variant === 'ghost' && 'text-hero-ink hover:bg-catalog-soft/80',
    paddingCls,
    block && 'w-full',
    className,
  )

  const content = (
    <>
      {Icon && <Icon size={small ? 16 : 18} strokeWidth={2} aria-hidden="true" className="shrink-0" />}
      <span>{children}</span>
    </>
  )

  if (to) {
    const disabled = rest.disabled === true
    return (
      <Link
        to={to}
        className={cls}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        onClick={(event) => {
          if (disabled) {
            event.preventDefault()
            return
          }
          onClick?.(event as unknown as MouseEvent<HTMLButtonElement>)
        }}
      >
        {content}
      </Link>
    )
  }

  return (
    <button type="button" className={cls} onClick={onClick} {...rest}>
      {content}
    </button>
  )
}
