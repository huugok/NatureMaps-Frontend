import { KeyRound, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { CLASS_CODE_PATTERN, EMAIL_PATTERN, normalizeClassCode, studentLogin } from '../../services/auth'
import { AuthButton, AuthError, AuthField } from './AuthControls'
import { AuthLayout } from './AuthLayout'
import { authErrorMessage } from './authErrors'

/**
 * Acceso de alumnos (como una sala de Socrative): código de clase que da el profesor
 * + el correo con el que el profesor dio de alta al alumno. Sin contraseña.
 */
export function StudentAccessPage() {
  const { t, setMode } = useApp()
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [classCode, setClassCode] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const code = normalizeClassCode(classCode)
    if (!CLASS_CODE_PATTERN.test(code)) return setError(t('auth.error.classCodeInvalid'))
    if (!EMAIL_PATTERN.test(email.trim())) return setError(t('auth.error.emailInvalid'))
    setError(null)
    setSending(true)
    try {
      const user = await studentLogin(code, email.trim())
      signIn(user)
      setMode('educativo')
      navigate('/alumno/listo', { replace: true })
    } catch (failure) {
      setError(authErrorMessage(failure, t, 'auth.error.student'))
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthLayout title={t('auth.student.title')} subtitle={t('auth.student.subtitle')} onBack={() => navigate('/login/academico')}>
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <AuthField
          icon={KeyRound}
          label={t('auth.classCode')}
          name="class-code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={t('auth.classCodePlaceholder')}
          value={classCode}
          onChange={(event) => setClassCode(event.target.value.toUpperCase())}
          maxLength={16}
          required
        />
        <AuthField
          icon={Mail}
          label={t('auth.email')}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder={t('auth.emailPlaceholder')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <AuthError message={error} />
        <AuthButton type="submit" disabled={sending} className="mt-2">
          {sending ? t('auth.sending') : t('auth.student.submit')}
        </AuthButton>
      </form>
    </AuthLayout>
  )
}
