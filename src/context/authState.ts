import { createContext } from 'react'
import type { Mode } from '../types'
import type { SessionUser } from '../types/auth'

export interface AuthState {
  /** Usuario con sesión iniciada; null si hay que pasar por el login. */
  user: SessionUser | null
  /**
   * Guarda el usuario tras un login, registro o acceso de alumno correcto.
   * Con `chooseMode` la persona debe pasar por la pantalla de elección de modo.
   */
  signIn: (user: SessionUser, options?: { chooseMode?: boolean }) => void
  /** true desde un login o registro Personal (o «Cambiar de modo») hasta que elige: nada queda marcado. */
  choosingMode: boolean
  /** La persona ya ha elegido modo. */
  endModeChoice: () => void
  /** Vuelve a pedir la elección de modo (selector del Inicio, sin ninguno marcado). */
  startModeChoice: () => void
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
