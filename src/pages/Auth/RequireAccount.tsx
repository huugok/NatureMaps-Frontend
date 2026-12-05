import { Navigate, Outlet } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { homePath } from './destination'

/**
 * Protege la app: sin sesión se vuelve al inicio; un alumno solo ve su pantalla de
 * acceso (su modo educativo llega después); el modo educativo es solo de profesores.
 */
export function RequireAccount() {
  const { user } = useAuth()
  const { mode } = useApp()
  if (!user || user.role === 'alumno') return <Navigate to={homePath(user, mode)} replace />
  if (mode === 'educativo' && user.role !== 'profesor') return <Navigate to="/modo" replace />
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
