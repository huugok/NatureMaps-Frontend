import type { Mode } from '../../types'
import type { SessionUser } from '../../types/auth'

export type AuthScope = 'personal' | 'academico'

/** Modos del ámbito Personal (paseantes y jugadores). El educativo es del Académico. */
export const PERSONAL_MODES: readonly Mode[] = ['aventura', 'descubridor', 'esencial']
export const DEFAULT_PERSONAL_MODE: Mode = 'descubridor'

/**
 * A dónde va cada usuario al iniciar sesión, y con qué modo:
 *  - alumno → sesión educativa del alumno (ruta asignada y cuestionario);
 *  - profesor que entra por Académico → Panel del Profesor (/profesor) en modo educativo;
 *  - el resto → el modo personal guardado en su cuenta; si no tiene, el que hubiera en
 *    este dispositivo; si tampoco, el modo personal por defecto («descubridor»).
 */
export function signInDestination(
  user: SessionUser,
  scope: AuthScope,
  currentMode: Mode | null,
): { path: string; mode: Mode } {
  if (user.role === 'alumno') return { path: '/alumno/sesion', mode: 'educativo' }
  if (scope === 'academico' && user.role === 'profesor') return { path: '/profesor', mode: 'educativo' }
  if (user.mode && PERSONAL_MODES.includes(user.mode)) return { path: '/inicio', mode: user.mode }
  if (currentMode && PERSONAL_MODES.includes(currentMode)) return { path: '/inicio', mode: currentMode }
  return { path: '/inicio', mode: DEFAULT_PERSONAL_MODE }
}

/** Pantalla de inicio de cada usuario según su sesión y su modo (la usa la raíz «/»). */
export function homePath(user: SessionUser | null, mode?: Mode | null): string {
  if (!user) return '/bienvenida'
  if (user.role === 'alumno') return '/alumno/sesion'
  if (user.role === 'profesor' && mode === 'educativo') return '/profesor'
  return '/inicio'
}
