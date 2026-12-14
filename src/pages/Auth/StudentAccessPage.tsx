import { ArrowRight, GraduationCap, KeyRound, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import {
  AuthError as ApiError,
  CLASS_CODE_PATTERN,
  EMAIL_PATTERN,
  isInstitutionalTeacherEmail,
  normalizeClassCode,
  studentLogin,
} from '../../services/auth'
import { AuthButton, AuthError, AuthField } from './AuthControls'
import { AuthLayout } from './AuthLayout'
import { authErrorMessage } from './authErrors'

/**
 * Acceso de alumnos (como una sala de Socrative): código de clase que da el profesor
 * + el correo con el que el profesor dio de alta al alumno. Sin contraseña.
 * PA 4254: si un docente introduce su correo institucional (@edu.gva.es o equivalente),
 * se sugiere y ofrece acceso directo al Panel del Profesor.
 */
export function StudentAccessPage() {
  const { t, setMode } = useApp()
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [classCode, setClassCode] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [teacherSuggested, setTeacherSuggested] = useState(false)
  const [sending, setSending] = useState(false)

  const looksLikeTeacherEmail = email.trim().length > 0 && isInstitutionalTeacherEmail(email)
  const showTeacherRedirect = teacherSuggested || looksLikeTeacherEmail

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmedEmail = email.trim()
    if (isInstitutionalTeacherEmail(trimmedEmail)) {
      setTeacherSuggested(true)
      setError(null)
      return
    }
    const code = normalizeClassCode(classCode)
    if (!CLASS_CODE_PATTERN.test(code)) return setError(t('auth.error.classCodeInvalid'))
    if (!EMAIL_PATTERN.test(trimmedEmail)) return setError(t('auth.error.emailInvalid'))
    setError(null)
    setTeacherSuggested(false)
    setSending(true)
    try {
      const user = await studentLogin(code, trimmedEmail)
      signIn(user)
      setMode('educativo')
      navigate('/alumno/sesion', { replace: true })
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'TEACHER_REDIRECT') {
        setTeacherSuggested(true)
        setError(null)
      } else {
        setError(authErrorMessage(failure, t, 'auth.error.student'))
      }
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
          onChange={(event) => {
            setEmail(event.target.value)
            setTeacherSuggested(false)
          }}
          required
        />

        {showTeacherRedirect && (
          <div
            role="status"
            className="flex flex-col gap-2.5 rounded-card border border-white/40 bg-white/18 px-4 py-3.5 text-small text-white shadow-[inset_0_2px_4px_rgb(255_255_255/0.15)]"
          >
            <div className="flex items-center gap-2 font-bold">
              <GraduationCap size={18} aria-hidden="true" />
              <span>{t('auth.student.teacherRedirectTitle')}</span>
            </div>
            <p className="leading-snug text-white/95">{t('auth.student.teacherRedirectDesc')}</p>
            <button
              type="button"
              onClick={() => navigate('/login/academico', { state: { email: email.trim() } })}
              className="mt-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 py-2 text-small font-bold text-catalog-night shadow-raised transition active:scale-[0.98]"
            >
              <span>{t('auth.student.teacherRedirectAction')}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        <AuthError message={error} />
        <AuthButton type="submit" disabled={sending} className="mt-2">
          {sending ? t('auth.sending') : t('auth.student.submit')}
        </AuthButton>
      </form>
    </AuthLayout>
  )
}
