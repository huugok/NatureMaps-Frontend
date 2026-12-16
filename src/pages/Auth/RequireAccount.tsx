import { useEffect } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { DEFAULT_PERSONAL_MODE, homePath, PERSONAL_MODES } from './destination'

/**
 * Protege la app: sin sesión se vuelve al inicio; un alumno solo ve su bienvenida y su
 * test (rutas /alumno, fuera de aquí); el modo educativo es solo de profesores. Si falta
 * modo o es inválido se asigna el personal guardado (o el por defecto) sin ir a /modo.
 */
export function RequireAccount() {
  const { user } = useAuth()
  const { mode, setMode } = useApp()
  const invalidMode = Boolean(user && user.role !== 'alumno' && (!mode || (mode === 'educativo' && user.role !== 'profesor')))

  useEffect(() => {
    if (!invalidMode || !user || user.kind !== 'user') return
    const fallback = user.mode && PERSONAL_MODES.includes(user.mode) ? user.mode : DEFAULT_PERSONAL_MODE
    setMode(fallback)
  }, [invalidMode, setMode, user])

  if (!user || user.role === 'alumno') return <Navigate to={homePath(user, mode)} replace />
  if (invalidMode) return null
  return <Outlet />
}

/** Pantallas de acceso: con sesión iniciada se va directo a la pantalla de su modo. */
export function PublicOnly() {
  const { user } = useAuth()
  const { mode } = useApp()
  if (user) return <Navigate to={homePath(user, mode)} replace />
  return <Outlet />
}

/** Raíz «/»: decide la primera pantalla según la sesión y el modo. */
export function HomeRedirect() {
  const { user } = useAuth()
  const { mode } = useApp()
  return <Navigate to={homePath(user, mode)} replace />
}
