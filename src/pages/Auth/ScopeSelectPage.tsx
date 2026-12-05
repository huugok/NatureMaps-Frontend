import { Backpack, Smile, type LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { StringKey } from '../../i18n/strings'
import { AuthBackground, AuthHeading, AuthLogo } from './AuthLayout'

interface ScopeOption {
  path: string
  icon: LucideIcon
  titleKey: StringKey
  descriptionKey: StringKey
}

// Personal: paseantes y jugadores. Académico: profesores (y, desde ahí, sus alumnos).
const SCOPES: ScopeOption[] = [
  { path: '/login/personal', icon: Smile, titleKey: 'auth.scope.personal', descriptionKey: 'auth.scope.personal.desc' },
  { path: '/login/academico', icon: Backpack, titleKey: 'auth.scope.academic', descriptionKey: 'auth.scope.academic.desc' },
]

/** Pantalla MODE SELECTION del Figma: Personal o Académico, antes del login. */
export function ScopeSelectPage() {
  const { t } = useApp()
  const navigate = useNavigate()
  return (
    <AuthBackground>
      <div className="pt-20">
        <AuthHeading title={t('auth.scope.title')} subtitle={t('auth.scope.subtitle')} />
      </div>
      <ul className="mt-16 flex flex-col gap-6 px-4">
        {SCOPES.map(({ path, icon: Icon, titleKey, descriptionKey }) => (
          <li key={path}>
            <button
              type="button"
              onClick={() => navigate(path)}
              className="flex w-full items-center gap-4 rounded-[50px] border border-white/30 bg-white/15 py-4 pr-6 pl-4 text-left shadow-[inset_0_4px_4px_rgb(255_255_255/0.12),0_8px_24px_-12px_rgb(0_40_45/0.5)] transition hover:bg-white/25 active:scale-[0.98]"
            >
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full border border-white/40 bg-white/20">
                <Icon size={22} />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-display text-[21px]">{t(titleKey)}</span>
                <span className="text-[16px] leading-snug font-bold text-white">{t(descriptionKey)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-auto flex justify-center pt-10">
        <AuthLogo size="sm" />
      </div>
    </AuthBackground>
  )
}
