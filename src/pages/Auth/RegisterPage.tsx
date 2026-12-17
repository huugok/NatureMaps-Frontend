import { Lock, Mail, User } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { EMAIL_PATTERN, PASSWORD_MIN_LENGTH, register } from '../../services/auth'
import { AuthButton, AuthCheckbox, AuthError, AuthField } from './AuthControls'
import { AuthLayout } from './AuthLayout'
import { LegalSheet, type LegalDoc } from './LegalSheet'
import { authErrorMessage, focusFirstInvalid } from './authErrors'
import { signInDestination, type AuthScope } from './destination'

type Field = 'name' | 'email' | 'password' | 'confirm' | 'teacher' | 'terms'

export interface RegisterPageProps {
  /** En Académico se pide certificar que se es profesor; en Personal, no. */
  scope: AuthScope
}

/** Registro de cuenta. Deja la sesión iniciada y lleva a su modo. */
export function RegisterPage({ scope }: RegisterPageProps) {
  const { t, mode, setMode } = useApp()
  const { signIn, rememberMode } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [isTeacher, setIsTeacher] = useState(false)
  // Sin marcar de inicio: el consentimiento tiene que ser expreso (art. 7 RGPD).
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [legalDoc, setLegalDoc] = useState<LegalDoc | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({})
  const [attempt, setAttempt] = useState(0)
  const [sending, setSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const academic = scope === 'academico'

  useEffect(() => focusFirstInvalid(formRef.current), [attempt])
  const closeLegal = useCallback(() => setLegalDoc(null), [])

  function clearFieldError(field: Field) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    // Se validan todos los campos a la vez para marcar cada uno; nada sale hacia el servidor.
    const errors: Partial<Record<Field, string>> = {}
    if (name.trim().length === 0) errors.name = t('auth.error.required')
    if (email.trim().length === 0) errors.email = t('auth.error.required')
    else if (!EMAIL_PATTERN.test(email.trim())) errors.email = t('auth.error.emailInvalid')
    if (password.length === 0) errors.password = t('auth.error.required')
    else if (password.length < PASSWORD_MIN_LENGTH) errors.password = t('auth.error.passwordShort')
    if (confirm.length === 0) errors.confirm = t('auth.error.required')
    else if (confirm !== password) errors.confirm = t('auth.error.passwordMismatch')
    if (academic && !isTeacher) errors.teacher = t('auth.register.teacherRequired')
    if (!acceptTerms) errors.terms = t('auth.register.termsRequired')
    setFieldErrors(errors)
    setError(null)
    if (Object.values(errors).some(Boolean)) return setAttempt((n) => n + 1)
    setSending(true)
    try {
      const user = await register({ name: name.trim(), email: email.trim(), password, isTeacher: academic && isTeacher, acceptTerms })
      const next = signInDestination(user, scope, mode)
      signIn(user, { chooseMode: next.chooseMode })
      setMode(next.mode)
      if (next.mode) rememberMode(next.mode, user)
      navigate(next.path, { replace: true })
    } catch (failure) {
      setError(authErrorMessage(failure, t, 'auth.error.generic'))
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthLayout title={t('auth.register.title')} subtitle={t('auth.register.subtitle')} onBack={() => navigate(`/login/${scope}`)}>
      <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <AuthField
          icon={User}
          label={t('auth.name')}
          name="name"
          autoComplete="name"
          placeholder={t('auth.namePlaceholder')}
          value={name}
          error={fieldErrors.name}
          onChange={(event) => {
            setName(event.target.value)
            clearFieldError('name')
          }}
          maxLength={80}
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
          error={fieldErrors.email}
          onChange={(event) => {
            setEmail(event.target.value)
            clearFieldError('email')
          }}
          required
        />
        <AuthField
          icon={Lock}
          label={t('auth.password')}
          type="password"
          name="new-password"
          autoComplete="new-password"
          placeholder={t('auth.passwordPlaceholder')}
          revealable
          hint={t('auth.passwordHint')}
          value={password}
          error={fieldErrors.password}
          onChange={(event) => {
            setPassword(event.target.value)
            clearFieldError('password')
          }}
          required
        />
        <AuthField
          icon={Lock}
          label={t('auth.passwordConfirm')}
          type="password"
          name="confirm-password"
          autoComplete="new-password"
          placeholder={t('auth.passwordConfirmPlaceholder')}
          revealable
          value={confirm}
          error={fieldErrors.confirm}
          onChange={(event) => {
            setConfirm(event.target.value)
            clearFieldError('confirm')
          }}
          required
        />

        {academic && (
          <AuthCheckbox
            checked={isTeacher}
            error={fieldErrors.teacher}
            onChange={(checked) => {
              setIsTeacher(checked)
              clearFieldError('teacher')
            }}
            hint={t('auth.register.teacherHint')}
          >
            {t('auth.register.teacher')}
          </AuthCheckbox>
        )}

        <AuthCheckbox
          checked={acceptTerms}
          error={fieldErrors.terms}
          onChange={(checked) => {
            setAcceptTerms(checked)
            clearFieldError('terms')
          }}
        >
          <span>
            {t('auth.register.acceptPrefix')}
            <LegalLink onClick={() => setLegalDoc('terms')}>{t('auth.register.termsLink')}</LegalLink>
            {t('auth.register.acceptMiddle')}
            <LegalLink onClick={() => setLegalDoc('privacy')}>{t('auth.register.privacyLink')}</LegalLink>
          </span>
        </AuthCheckbox>

        <AuthError message={error} />
        <AuthButton type="submit" disabled={sending} className="mt-2">
          {sending ? t('auth.sending') : t('auth.register.submit')}
        </AuthButton>
      </form>

      <p className="auth-vignette text-center text-[16px] font-bold text-white">
        {t('auth.register.hasAccount')}{' '}
        <Link to={`/login/${scope}`} className="font-bold text-white underline underline-offset-4">
          {t('auth.register.login')}
        </Link>
      </p>

      {legalDoc && <LegalSheet doc={legalDoc} onClose={closeLegal} />}
    </AuthLayout>
  )
}

/** Enlace dentro del texto de la casilla: abre el texto legal sin marcarla. */
function LegalLink({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault()
        onClick()
      }}
      className="inline cursor-pointer font-bold text-white underline underline-offset-4"
    >
      {children}
    </button>
  )
}
