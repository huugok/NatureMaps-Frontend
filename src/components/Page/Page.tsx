import { ArrowLeft, Settings as SettingsIcon, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { cn } from '../../utils/cn'
import { AdventureShell } from '../../pages/Adventure/AdventureShell'
import { IconButton } from '../ui/IconButton'

export interface PageProps {
  title: string
  subtitle?: string
  /** Muestra la flecha de volver. */
  back?: boolean
  /** Callback de vuelta; si no se pasa, retrocede en el historial. */
  onBack?: () => void
  /** Clases opcionales para adaptar el aspecto del botón volver. */
  backClassName?: string
  /** Acciones adicionales a la derecha de la cabecera. */
  actions?: ReactNode
  /** Muestra el acceso a Ajustes. Por defecto, sí. */
  settings?: boolean
  /** Contenido a ancho completo sin márgenes (p. ej. un mapa). */
  flush?: boolean
  className?: string
  /** En el modo aventura la pantalla se viste con el fondo y los colores del juego. */
  adventureSkin?: boolean
  children: ReactNode
}

/**
 * Plantilla común de TODAS las pantallas: cabecera + cuerpo.
 * Una pantalla nueva empieza siempre así:
 *
 *   <Page title="Mi pantalla" back>
 *     ...contenido...
 *   </Page>
 */
export function Page({ title, subtitle, back, onBack, backClassName, actions, settings = true, flush, className, adventureSkin, children }: PageProps) {
  const { t, mode } = useApp()
  const { user } = useAuth()
  const navigate = useNavigate()
  if (adventureSkin && mode === 'aventura') {
    return (
      <AdventureShell title={title} back={back ? (onBack ?? (() => navigate(-1))) : undefined}>
        <div className="adv-skin flex flex-col gap-3">
          {subtitle && <p className="-mt-2 text-small text-[#0B4F52]/80 text-pretty">{subtitle}</p>}
          {children}
        </div>
      </AdventureShell>
    )
  }
  return (
    <div className={cn('liquid-glass-page flex min-h-full flex-col pt-[env(safe-area-inset-top)]', flush && 'h-full', className)}>
      <header className="flex items-center gap-3 px-4 pt-[calc(20px+var(--app-top-inset))] pb-4">
        {back && <IconButton icon={ArrowLeft} label={t('common.back')} onClick={onBack ?? (() => navigate(-1))} className={backClassName} />}
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-title text-balance break-words">{title}</h1>
          {subtitle && <p className="mt-0.5 text-small text-muted text-pretty">{subtitle}</p>}
        </div>
        {actions}
        {settings && user && (
          <IconButton icon={UserRound} label={t('profile.title')} onClick={() => navigate('/perfil')} />
        )}
        {settings && (
          <IconButton
            icon={SettingsIcon}
            label={t('settings.title')}
            variant="accent"
            onClick={() => navigate('/ajustes')}
          />
        )}
      </header>
      <div className={cn('flex flex-1 flex-col', !flush && 'gap-3 px-4 pb-6')}>{children}</div>
    </div>
  )
}
