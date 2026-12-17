import { KeyRound, Mail } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { CLASS_CODE_PATTERN, EMAIL_PATTERN, normalizeClassCode, studentLogin } from '../../services/auth'
import { AuthButton, AuthError, AuthField } from './AuthControls'
import { AuthLayout } from './AuthLayout'
import { authErrorMessage, focusFirstInvalid } from './authErrors'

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
  const [fieldErrors, setFieldErrors] = useState<{ classCode?: string; email?: string }>({})
  const [attempt, setAttempt] = useState(0)
  const [sending, setSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => focusFirstInvalid(formRef.current), [attempt])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const code = normalizeClassCode(classCode)
    const errors: { classCode?: string; email?: string } = {}
    if (code.length === 0) errors.classCode = t('auth.error.required')
    else if (!CLASS_CODE_PATTERN.test(code)) errors.classCode = t('auth.error.classCodeInvalid')
    if (email.trim().length === 0) errors.email = t('auth.error.required')
    else if (!EMAIL_PATTERN.test(email.trim())) errors.email = t('auth.error.emailInvalid')
    setFieldErrors(errors)
    setError(null)
    if (errors.classCode || errors.email) return setAttempt((n) => n + 1)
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
      <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <AuthField
          icon={KeyRound}
          label={t('auth.classCode')}
          name="class-code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={t('auth.classCodePlaceholder')}
          value={classCode}
          error={fieldErrors.classCode}
          onChange={(event) => {
            setClassCode(event.target.value.toUpperCase())
            setFieldErrors((current) => ({ ...current, classCode: undefined }))
          }}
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
          error={fieldErrors.email}
          onChange={(event) => {
            setEmail(event.target.value)
            setFieldErrors((current) => ({ ...current, email: undefined }))
          }}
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
