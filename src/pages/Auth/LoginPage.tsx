import { GraduationCap, Lock, Mail, User } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { AuthError as ApiError, EMAIL_PATTERN, login, logout } from '../../services/auth'
import { AuthButton, AuthError, AuthField } from './AuthControls'
import { AuthLayout } from './AuthLayout'
import { authErrorMessage, focusFirstInvalid } from './authErrors'
import { signInDestination, type AuthScope } from './destination'

export interface LoginPageProps {
  /** Personal (paseantes y jugadores) o Académico (profesorado, con acceso de alumnos). */
  scope: AuthScope
}

/** Login con correo y contraseña. */
export function LoginPage({ scope }: LoginPageProps) {
  const { t, mode, setMode } = useApp()
  const { signIn, rememberMode } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [attempt, setAttempt] = useState(0)
  const [sending, setSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const academic = scope === 'academico'

  // Tras un envío con errores, el foco va al primer campo marcado.
  useEffect(() => focusFirstInvalid(formRef.current), [attempt])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const errors: { email?: string; password?: string } = {}
    if (email.trim().length === 0) errors.email = t('auth.error.required')
    else if (!EMAIL_PATTERN.test(email.trim())) errors.email = t('auth.error.emailInvalid')
    if (password.length === 0) errors.password = t('auth.error.required')
    setFieldErrors(errors)
    setError(null)
    if (errors.email || errors.password) return setAttempt((n) => n + 1)
    setSending(true)
    try {
      const user = await login(email.trim(), password)
      // El acceso académico es solo para profesores: una cuenta normal entra por Personal.
      if (academic && user.role !== 'profesor') {
        await logout().catch(() => undefined)
        setError(t('auth.academic.notTeacher'))
        return
      }
      const next = signInDestination(user, scope, mode)
      signIn(user, { chooseMode: next.chooseMode })
      setMode(next.mode)
      if (next.mode) rememberMode(next.mode, user)
      navigate(next.path, { replace: true })
    } catch (failure) {
      setError(authErrorMessage(failure, t, 'auth.error.credentials'))
      // Credenciales rechazadas: se vacía la contraseña y se mantiene el correo.
      if (failure instanceof ApiError && failure.status === 401) setPassword('')
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthLayout
      title={academic ? t('auth.academic.title') : t('auth.login.title')}
      subtitle={academic ? t('auth.academic.subtitle') : t('auth.login.subtitle')}
      onBack={() => navigate('/acceso')}
    >
      <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <AuthField
          icon={Mail}
          label={t('auth.email')}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder={t('auth.emailPlaceholder')}
          value={email}
          error={fieldErrors.email}
          onChange={(event) => {
            setEmail(event.target.value)
            setFieldErrors((current) => ({ ...current, email: undefined }))
          }}
          required
        />
        <AuthField
          icon={Lock}
          label={t('auth.password')}
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder={t('auth.passwordPlaceholder')}
          revealable
          value={password}
          error={fieldErrors.password}
          onChange={(event) => {
            setPassword(event.target.value)
            setFieldErrors((current) => ({ ...current, password: undefined }))
          }}
          required
        />
        <AuthError message={error} />
        <AuthButton type="submit" disabled={sending} className="mt-2">
          {sending ? t('auth.sending') : t('auth.login.submit')}
        </AuthButton>
      </form>

      <p className="auth-vignette text-center text-[16px] font-bold text-white">
        {t('auth.login.noAccount')}{' '}
        <Link to={`/registro/${scope}`} className="font-bold text-white underline underline-offset-4">
          {t('auth.login.register')}
        </Link>
      </p>

      <AuthButton variant="glass" onClick={() => navigate(`/demo/${scope}`)}>
        <User size={20} aria-hidden="true" />
        {t('auth.demo.button')}
      </AuthButton>

      {academic && (
        <AuthButton variant="glass" onClick={() => navigate('/alumno')}>
          <GraduationCap size={20} aria-hidden="true" />
          {t('auth.login.student')}
        </AuthButton>
      )}
    </AuthLayout>
  )
}
