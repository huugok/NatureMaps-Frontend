import { ArrowRight, GraduationCap, Lock, Mail } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import {
  AuthError as ApiError,
  EMAIL_PATTERN,
  isInstitutionalTeacherEmail,
  login,
  logout,
} from '../../services/auth'
import { AuthButton, AuthError, AuthField } from './AuthControls'
import { AuthLayout } from './AuthLayout'
import { authErrorMessage, focusFirstInvalid } from './authErrors'
import { signInDestination, type AuthScope } from './destination'

export interface LoginPageProps {
  /** Personal (paseantes y jugadores) o Académico (profesorado, con acceso de alumnos). */
  scope: AuthScope
}

/** Login con correo y contraseña. En Académico valida dominio institucional docente (@edu.gva.es o equivalentes). */
export function LoginPage({ scope }: LoginPageProps) {
  const { t, mode, setMode } = useApp()
  const { signIn, rememberMode } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const prefilledEmail = typeof (location.state as { email?: unknown } | null)?.email === 'string'
    ? (location.state as { email: string }).email
    : ''
  const [email, setEmail] = useState(prefilledEmail)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [attempt, setAttempt] = useState(0)
  const [sending, setSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const academic = scope === 'academico'
  const showTeacherHint = !academic && email.trim().length > 0 && isInstitutionalTeacherEmail(email)

  // Tras un envío con errores, el foco va al primer campo marcado.
  useEffect(() => focusFirstInvalid(formRef.current), [attempt])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmedEmail = email.trim()
    const errors: { email?: string; password?: string } = {}
    if (trimmedEmail.length === 0) errors.email = t('auth.error.required')
    else if (!EMAIL_PATTERN.test(trimmedEmail)) errors.email = t('auth.error.emailInvalid')
    if (password.length === 0) errors.password = t('auth.error.required')
    setFieldErrors(errors)
    setError(null)
    if (errors.email || errors.password) return setAttempt((n) => n + 1)

    // PA 4254: el modo Profesor/Docente solo admite cuentas institucionales (@edu.gva.es o equivalentes).
    if (academic && !isInstitutionalTeacherEmail(trimmedEmail)) {
      setError(t('auth.academic.institutionalOnly'))
      return
    }

    setSending(true)
    try {
      const user = academic ? await login(trimmedEmail, password, 'academico') : await login(trimmedEmail, password)
      // El acceso académico es solo para profesores: una cuenta normal entra por Personal.
      if (academic && user.role !== 'profesor') {
        await logout().catch(() => undefined)
        setError(t('auth.academic.notTeacher'))
        return
      }
      const next = signInDestination(user, scope, mode)
      signIn(user)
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
      {academic && (
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/35 bg-white/15 px-3.5 py-1.5 text-small font-bold text-white shadow-[inset_0_2px_4px_rgb(255_255_255/0.15)]">
          <GraduationCap size={16} aria-hidden="true" />
          <span>{t('auth.academic.badge')}</span>
        </div>
      )}

      <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <AuthField
          icon={Mail}
          label={t('auth.email')}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder={academic ? t('auth.academic.emailPlaceholder') : t('auth.emailPlaceholder')}
          value={email}
          error={fieldErrors.email}
          onChange={(event) => {
            setEmail(event.target.value)
            setFieldErrors((current) => ({ ...current, email: undefined }))
            if (error) setError(null)
          }}
          required
        />
        <AuthField
          icon={Lock}
          label={t('auth.password')}
          type="password"
          name="password"
          autoComplete="current-password"
          revealable
          value={password}
          error={fieldErrors.password}
          onChange={(event) => {
            setPassword(event.target.value)
            setFieldErrors((current) => ({ ...current, password: undefined }))
          }}
          required
        />

        {showTeacherHint && (
          <div
            role="status"
            className="flex flex-col gap-2 rounded-card border border-white/35 bg-white/15 px-4 py-3 text-small text-white"
          >
            <p className="font-bold">{t('auth.academic.hintFromPersonal')}</p>
            <button
              type="button"
              onClick={() => navigate('/login/academico', { state: { email: email.trim() } })}
              className="inline-flex w-fit items-center gap-1.5 font-bold text-white underline underline-offset-4"
            >
              <span>{t('auth.academic.goToTeacherLogin')}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}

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

      {academic && (
        <AuthButton variant="glass" onClick={() => navigate('/alumno')}>
          <GraduationCap size={20} aria-hidden="true" />
          {t('auth.login.student')}
        </AuthButton>
      )}
    </AuthLayout>
  )
}
