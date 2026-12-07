import { CircleCheck, LogOut } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { AuthButton } from './AuthControls'
import { AuthBackground, AuthLogo } from './AuthLayout'

/** Acceso de alumno correcto. El modo educativo del alumno se implementa más adelante. */
export function StudentWelcomePage() {
  const { t, setMode } = useApp()
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  if (user?.role !== 'alumno') return <Navigate to="/" replace />

  return (
    <AuthBackground>
      <div className="flex justify-center pt-12">
        <AuthLogo />
      </div>
      <div className="mt-auto flex flex-col gap-6" role="status">
        <CircleCheck size={56} strokeWidth={1.5} aria-hidden="true" />
        <h1 className="auth-vignette font-display text-[34px] leading-[1.1] font-light">{t('auth.student.success')}</h1>
        <p className="auth-vignette text-[18px] leading-snug font-bold text-white">
          {t('auth.student.welcome', { name: user.firstName, className: user.className, code: user.classCode })}
        </p>
        <p className="rounded-panel border border-white/25 bg-white/10 px-5 py-4 text-[17px] font-bold shadow-[inset_0_4px_4px_rgb(255_255_255/0.1)]">
          {t('auth.student.soon')}
        </p>
      </div>
      <div className="mt-10">
        <AuthButton
          variant="glass"
          onClick={async () => {
            setMode(null)
            await signOut()
            navigate('/', { replace: true })
          }}
        >
          <LogOut size={20} aria-hidden="true" />
          {t('auth.logout')}
        </AuthButton>
      </div>
    </AuthBackground>
  )
}
