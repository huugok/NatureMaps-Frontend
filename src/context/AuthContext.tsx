import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthError, fetchCurrentUser, logout, readStoredUser, storeUser, updateMode } from '../services/auth'
import type { Mode } from '../types'
import type { SessionUser } from '../types/auth'
import { AuthContext, type AuthState } from './authState'
import { useApp } from './useApp'

/**
 * Sesión del usuario. Arranca con la copia guardada en el dispositivo para que la app
 * abra sin conexión (rutas y zonas descargadas) y luego la confirma con /auth/me:
 * solo se cierra si el servidor responde 401; un fallo de red mantiene la sesión.
 * El modo elegido vive en la cuenta: al abrir la app se toma el del servidor.
 */
export function AuthProvider({ children, initialUser }: { children: ReactNode; initialUser?: SessionUser | null }) {
  const { setMode } = useApp()
  const [user, setUser] = useState<SessionUser | null>(() => (initialUser !== undefined ? initialUser : readStoredUser()))

  // Solo al abrir la app: tras un login la sesión acaba de crearse y no hace falta
  // volver a comprobarla.
  useEffect(() => {
    if (initialUser !== undefined || readStoredUser() === null) return
    const controller = new AbortController()
    fetchCurrentUser(controller.signal)
      .then((fresh) => {
        storeUser(fresh)
        setUser(fresh)
        if (fresh.kind === 'user' && fresh.mode) setMode(fresh.mode)
      })
      .catch((error: unknown) => {
        if (error instanceof AuthError && error.status === 401) {
          storeUser(null)
          setUser(null)
        }
      })
    return () => controller.abort()
  }, [initialUser, setMode])

  const signIn = useCallback((next: SessionUser) => {
    storeUser(next)
    setUser(next)
  }, [])

  const rememberMode = useCallback((mode: Mode, account: SessionUser | null = user) => {
    if (account?.kind !== 'user' || account.mode === mode) return
    if (mode === 'educativo' && account.role !== 'profesor') return
    updateMode(mode)
      .then((fresh) => {
        storeUser(fresh)
        setUser(fresh)
      })
      .catch(() => undefined)
  }, [user])

  const signOut = useCallback(async () => {
    storeUser(null)
    setUser(null)
    await logout().catch(() => undefined)
  }, [])

  const value = useMemo<AuthState>(() => ({ user, signIn, rememberMode, signOut }), [user, signIn, rememberMode, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
