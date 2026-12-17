import { User } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { demoLogin } from '../../services/auth'
import { AuthButton, AuthError, AuthField } from './AuthControls'
import { AuthLayout } from './AuthLayout'
import { authErrorMessage, focusFirstInvalid } from './authErrors'
import { signInDestination, type AuthScope } from './destination'

export interface DemoAccessPageProps {
  scope: AuthScope
}

/** Acceso rápido con cuenta demo: solo pide un nombre y entra directamente. */
export function DemoAccessPage({ scope }: DemoAccessPageProps) {
  const { t, mode, setMode } = useApp()
  const { signIn, rememberMode } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [sending, setSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const academic = scope === 'academico'

  useEffect(() => focusFirstInvalid(formRef.current), [attempt])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (name.trim().length === 0) {
      setNameError(t('auth.error.required'))
      setError(null)
      return setAttempt((n) => n + 1)
    }
    setNameError(undefined)
    setError(null)
    setSending(true)
    try {
      const user = await demoLogin(name.trim(), academic)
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
    <AuthLayout title={t('auth.demo.title')} subtitle={t('auth.demo.subtitle')} onBack={() => navigate(`/login/${scope}`)}>
      <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <AuthField
          icon={User}
          label={t('auth.name')}
          name="name"
          autoComplete="name"
          placeholder={t('auth.namePlaceholder')}
          value={name}
          error={nameError}
          onChange={(event) => {
            setName(event.target.value)
            setNameError(undefined)
          }}
          maxLength={80}
          required
        />
        <AuthError message={error} />
        <AuthButton type="submit" disabled={sending} className="mt-2">
          {sending ? t('auth.sending') : t('auth.demo.submit')}
        </AuthButton>
      </form>
    </AuthLayout>
  )
}
