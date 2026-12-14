import type { StringKey } from '../../i18n/strings'
import { AuthError } from '../../services/auth'

/**
 * Traduce un fallo de /auth/* a un mensaje en el idioma de la app. Los 400 llegan ya
 * filtrados por la validación del formulario; si aun así llega uno, se muestra el texto
 * del backend (en español) antes que un mensaje genérico.
 */
/** Lleva el foco al primer campo marcado como inválido del formulario. */
export function focusFirstInvalid(form: HTMLFormElement | null) {
  form?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
}

export function authErrorMessage(
  error: unknown,
  t: (key: StringKey) => string,
  unauthorizedKey: StringKey,
): string {
  if (!(error instanceof AuthError)) return t('auth.error.generic')
  if (error.status === 0) return t(typeof navigator !== 'undefined' && navigator.onLine === false ? 'auth.error.offline' : 'auth.error.network')
  if (error.code === 'INSTITUTIONAL_EMAIL_REQUIRED') return t('auth.academic.institutionalOnly')
  if (error.code === 'NOT_TEACHER') return t('auth.academic.notTeacher')
  if (error.status === 401) return t(unauthorizedKey)
  if (error.status === 409) return t('auth.error.emailTaken')
  if (error.status === 429) return t('auth.error.tooMany')
  if (error.status === 400) return error.message
  return t('auth.error.generic')
}
