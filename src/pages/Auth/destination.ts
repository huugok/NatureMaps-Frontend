import type { Mode } from '../../types'
import type { SessionUser } from '../../types/auth'

/** Panel del profesor: la pantalla de inicio del modo educativo. */
export const TEACHER_HOME = '/profesor'

export type AuthScope = 'personal' | 'academico'

/** Modos del ámbito Personal (paseantes y jugadores). El educativo es del Académico. */
export const PERSONAL_MODES: readonly Mode[] = ['aventura', 'descubridor', 'esencial']
export const DEFAULT_PERSONAL_MODE: Mode = 'descubridor'

/**
 * A dónde va cada usuario al iniciar sesión, y con qué modo:
 *  - alumno → su pantalla de bienvenida, desde donde hace el test final;
 *  - profesor que entra por Académico → panel del profesor (modo educativo);
 *  - el resto (ámbito Personal) → siempre el selector de modo del Inicio (Paseo | Aventura), sin ninguno marcado;
 *    detrás va el modo guardado en su cuenta, el del dispositivo o el por defecto («descubridor»),
 *    que es el que rige hasta que elija. Con la sesión ya abierta se entra directo a «/inicio».
 */
export function signInDestination(
  user: SessionUser,
  scope: AuthScope,
  currentMode: Mode | null,
): { path: string; mode: Mode; chooseMode?: boolean } {
  if (user.role === 'alumno') return { path: '/alumno/listo', mode: 'educativo' }
  if (scope === 'academico' && user.role === 'profesor') return { path: TEACHER_HOME, mode: 'educativo' }
  const mode =
    user.mode && PERSONAL_MODES.includes(user.mode)
      ? user.mode
      : currentMode && PERSONAL_MODES.includes(currentMode)
        ? currentMode
        : DEFAULT_PERSONAL_MODE
  return { path: '/inicio', mode, chooseMode: true }
}

/** Pantalla de inicio de cada usuario según su sesión y su modo (la usa la raíz «/»). */
export function homePath(user: SessionUser | null, mode?: Mode | null): string {
  if (!user) return '/bienvenida'
  if (user.role === 'alumno') return '/alumno/listo'
  if (user.role === 'profesor' && mode === 'educativo') return TEACHER_HOME
  return '/inicio'
}
