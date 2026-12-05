import type { Mode } from '../../types'
import type { SessionUser } from '../../types/auth'

export type AuthScope = 'personal' | 'academico'

/** Modos del ámbito Personal (paseantes y jugadores). El educativo es del Académico. */
export const PERSONAL_MODES: readonly Mode[] = ['aventura', 'descubridor', 'esencial']

/**
 * A dónde va cada usuario al iniciar sesión, y con qué modo:
 *  - alumno → confirmación de acceso (el modo educativo del alumno llega después);
 *  - profesor que entra por Académico → modo educativo;
 *  - el resto → el modo personal guardado en su cuenta; si no tiene, el que hubiera en
 *    este dispositivo; si tampoco, la selección de modo.
 */
export function signInDestination(
  user: SessionUser,
  scope: AuthScope,
  currentMode: Mode | null,
): { path: string; mode: Mode | null } {
  if (user.role === 'alumno') return { path: '/alumno/listo', mode: 'educativo' }
  if (scope === 'academico' && user.role === 'profesor') return { path: '/inicio', mode: 'educativo' }
  if (user.mode && PERSONAL_MODES.includes(user.mode)) return { path: '/inicio', mode: user.mode }
  if (currentMode && PERSONAL_MODES.includes(currentMode)) return { path: '/inicio', mode: currentMode }
  return { path: '/modo', mode: null }
}

/** Pantalla de inicio de cada usuario según su sesión y su modo (la usa la raíz «/»). */
export function homePath(user: SessionUser | null, mode: Mode | null): string {
  if (!user) return '/bienvenida'
  if (user.role === 'alumno') return '/alumno/listo'
  if (mode === 'educativo' && user.role !== 'profesor') return '/modo'
  return mode ? '/inicio' : '/modo'
}
