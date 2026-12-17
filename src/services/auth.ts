import type { Mode } from '../types'
import type { SessionUser } from '../types/auth'
import { API_URL } from './api'

// Login, registro y acceso de alumnos contra el backend (/auth/*).
// La sesión es una cookie httpOnly que pone el backend: el navegador la envía sola con
// `credentials: 'include'` y el JavaScript no puede leerla. Aquí solo se guarda una copia
// del usuario (nombre, rol…, nunca la sesión) para abrir la app sin conexión.

export const SESSION_STORAGE_KEY = 'naturemaps:session'

/** Error de la API con su estado HTTP; `status` 0 = sin conexión con el servidor. */
export class AuthError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'AuthError'
    this.status = status
  }
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: 'include',
      headers: init.body === undefined ? init.headers : { 'Content-Type': 'application/json', ...init.headers },
    })
  } catch {
    throw new AuthError(0, 'Sin conexión con el servidor')
  }
  if (!res.ok) {
    let message = `${init.method ?? 'GET'} ${path} → ${res.status}`
    try {
      const data = (await res.json()) as { error?: unknown }
      if (typeof data.error === 'string') message = data.error
    } catch {
      /* respuesta sin JSON */
    }
    throw new AuthError(res.status, message)
  }
  return res
}

async function postUser(path: string, body: Record<string, unknown>): Promise<SessionUser> {
  const res = await request(path, { method: 'POST', body: JSON.stringify(body) })
  return ((await res.json()) as { user: SessionUser }).user
}

export function login(email: string, password: string): Promise<SessionUser> {
  return postUser('/auth/login', { email, password })
}

/** `acceptTerms`: casilla de condiciones de uso y política de privacidad (el backend la exige). */
export function register(data: { name: string; email: string; password: string; isTeacher: boolean; acceptTerms: boolean }): Promise<SessionUser> {
  return postUser('/auth/registro', data)
}

export function studentLogin(classCode: string, email: string): Promise<SessionUser> {
  return postUser('/auth/alumno', { classCode, email })
}

export function demoLogin(name: string, isTeacher = false): Promise<SessionUser> {
  return postUser('/auth/demo', { name, isTeacher })
}

export async function fetchCurrentUser(signal?: AbortSignal): Promise<SessionUser> {
  const res = await request('/auth/me', signal ? { signal } : {})
  return ((await res.json()) as { user: SessionUser }).user
}

/** Guarda en la cuenta el modo elegido, para abrir el mismo en cualquier dispositivo. */
export async function updateMode(mode: Mode): Promise<SessionUser> {
  const res = await request('/auth/me', { method: 'PATCH', body: JSON.stringify({ mode }) })
  return ((await res.json()) as { user: SessionUser }).user
}

export async function logout(): Promise<void> {
  await request('/auth/logout', { method: 'POST' })
}

export function readStoredUser(): SessionUser | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const user = JSON.parse(raw) as Partial<SessionUser>
    return user && typeof user.id === 'number' && (user.role === 'usuario' || user.role === 'profesor' || user.role === 'alumno')
      ? (user as SessionUser)
      : null
  } catch {
    return null
  }
}

export function storeUser(user: SessionUser | null) {
  try {
    if (user) localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user))
    else localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    /* almacenamiento no disponible: la sesión dura lo que la pestaña */
  }
}

/** Validaciones del formulario, las mismas que aplica el backend. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const PASSWORD_MIN_LENGTH = 8
export const CLASS_CODE_PATTERN = /^[A-Z0-9]{4,12}$/

export function normalizeClassCode(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase()
}
