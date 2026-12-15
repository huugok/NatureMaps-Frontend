import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_PERSONAL_MODE, PERSONAL_MODES } from '../pages/Auth/destination'
import { AuthError, fetchCurrentUser, logout, readStoredUser, storeUser, updateMode } from '../services/auth'
import { invalidateRouteListCache } from '../services/routes'
import type { Mode } from '../types'
import type { SessionUser } from '../types/auth'
import { AuthContext, type AuthState } from './authState'
import { useApp } from './useApp'

/**
 * Sesión del usuario. Arranca con la copia guardada en el dispositivo para que la app
 * abra sin conexión (rutas y zonas descargadas) y luego la confirma con /auth/me:
 * solo se cierra si el servidor responde 401; un fallo de red mantiene la sesión.
 * El modo elegido vive en la cuenta: al abrir la app se toma el del servidor, salvo
 * que un profesor tenga activo el modo educativo en la sesión actual.
 */
export function AuthProvider({ children, initialUser }: { children: ReactNode; initialUser?: SessionUser | null }) {
  const { mode, setMode } = useApp()
  const modeRef = useRef<Mode | null>(mode)
  useEffect(() => {
    modeRef.current = mode
  }, [mode])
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
        if (fresh.kind === 'user') {
          if (fresh.role === 'profesor' && modeRef.current === 'educativo') return
          if (fresh.mode && PERSONAL_MODES.includes(fresh.mode)) setMode(fresh.mode)
          else if (!modeRef.current || (modeRef.current === 'educativo' && fresh.role !== 'profesor')) {
            setMode(DEFAULT_PERSONAL_MODE)
          }
        }
      })
      .catch((error: unknown) => {
        if (error instanceof AuthError && error.status === 401) {
          storeUser(null)
          setUser(null)
          invalidateRouteListCache()
        }
      })
    return () => controller.abort()
  }, [initialUser, setMode])

  const [choosingMode, setChoosingMode] = useState(false)
  const endModeChoice = useCallback(() => setChoosingMode(false), [])
  const startModeChoice = useCallback(() => setChoosingMode(true), [])

  const signIn = useCallback((next: SessionUser, options?: { chooseMode?: boolean }) => {
    invalidateRouteListCache()
    storeUser(next)
    setUser(next)
    setChoosingMode(Boolean(options?.chooseMode))
  }, [])

  const rememberMode = useCallback((nextMode: Mode, account: SessionUser | null = user) => {
    if (account?.kind !== 'user' || account.mode === nextMode) return
    // El modo educativo es de sesión (Académico); no sobrescribe la preferencia personal en BD.
    if (nextMode === 'educativo') return
    updateMode(nextMode)
      .then((fresh) => {
        storeUser(fresh)
        setUser(fresh)
      })
      .catch(() => undefined)
  }, [user])

  const signOut = useCallback(async () => {
    invalidateRouteListCache()
    storeUser(null)
    setUser(null)
    setChoosingMode(false)
    await logout().catch(() => undefined)
  }, [])

  const value = useMemo<AuthState>(
    () => ({ user, signIn, choosingMode, endModeChoice, startModeChoice, rememberMode, signOut }),
    [user, signIn, choosingMode, endModeChoice, startModeChoice, rememberMode, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
