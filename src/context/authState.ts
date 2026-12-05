import { createContext } from 'react'
import type { Mode } from '../types'
import type { SessionUser } from '../types/auth'

export interface AuthState {
  /** Usuario con sesión iniciada; null si hay que pasar por el login. */
  user: SessionUser | null
  /** Guarda el usuario tras un login, registro o acceso de alumno correcto. */
  signIn: (user: SessionUser) => void
  /**
   * Guarda el modo elegido en la cuenta (no hace nada con alumnos o sin sesión).
   * Sin conexión el modo se queda solo en el dispositivo. `account` sirve justo después
   * de un login, cuando el contexto todavía no tiene el usuario nuevo.
   */
  rememberMode: (mode: Mode, account?: SessionUser | null) => void
  /** Cierra la sesión en el servidor (si hay conexión) y en el dispositivo. */
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)
