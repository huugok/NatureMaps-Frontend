// Usuario de la sesión, tal como lo devuelve el backend (/auth/me, /auth/login…).
// Cuentas con contraseña: paseantes y jugadores ('usuario') y profesores ('profesor').
// Los alumnos entran con código de clase + correo y solo usan el modo educativo.

import type { Mode } from './index'

export type Role = 'usuario' | 'profesor' | 'alumno'

export interface AccountUser {
  kind: 'user'
  id: number
  name: string
  email: string
  role: 'usuario' | 'profesor'
  isAdmin?: boolean
  /** Último modo elegido, guardado en la cuenta (null si aún no ha elegido). */
  mode?: Mode | null
}

export interface StudentUser {
  kind: 'student'
  id: number
  name: string
  firstName: string
  lastName: string
  email: string
  role: 'alumno'
  classCode: string
  className: string
}

export type SessionUser = AccountUser | StudentUser
