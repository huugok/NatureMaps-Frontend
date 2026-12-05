import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { AuthButton } from './AuthControls'
import { AuthBackground, AuthHeading, AuthLogo } from './AuthLayout'

/** Pantalla INICIO del Figma: primera pantalla sin sesión. */
export function WelcomePage() {
  const { t } = useApp()
  const navigate = useNavigate()
  return (
    <AuthBackground>
      <div className="flex justify-center pt-12">
        <AuthLogo />
      </div>
      <div className="mt-auto flex flex-col gap-12">
        <AuthHeading size="lg" title={t('auth.welcome.title')} subtitle={t('auth.welcome.subtitle')} />
        <AuthButton variant="glass" onClick={() => navigate('/acceso')}>
          {t('auth.welcome.start')}
        </AuthButton>
      </div>
    </AuthBackground>
  )
}
