// Cliente HTTP mínimo para el backend de Nature MAPS (huugok/NatureMaps-Backend).
// La URL se configura en .env → VITE_API_URL (por defecto http://localhost:3000).
// En desarrollo, si la web se abre desde otra dirección que no sea localhost (un túnel para
// probar en el móvil), «localhost:3000» sería el propio móvil: se usa /api, que Vite reenvía
// al backend (ver `server.proxy` en vite.config.ts).

function defaultApiUrl(): string {
  const host = typeof window === 'undefined' ? 'localhost' : window.location.hostname
  const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
  return import.meta.env.DEV && !local ? '/api' : 'http://localhost:3000'
}

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? defaultApiUrl()

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { signal, credentials: 'include' })
  if (!res.ok) {
    // El estado HTTP viaja con el error para que cada pantalla decida qué
    // mostrar (p. ej. 404 → «no existe», otro → «reintenta»).
    const error = new Error(`GET ${path} → ${res.status}`) as Error & { status?: number }
    error.status = res.status
    throw error
  }
  return res.json() as Promise<T>
}

/** Escritura genérica (POST/PUT/DELETE) con cookies y mensaje de error del backend. */
export async function apiSend<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T | null> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    let message = `${method} ${path} → ${res.status}`
    try {
      const data = (await res.json()) as { error?: unknown }
      if (typeof data?.error === 'string' && data.error.trim().length > 0) message = data.error
    } catch {
      /* respuesta sin JSON */
    }
    const error = new Error(message) as Error & { status?: number }
    error.status = res.status
    throw error
  }
  if (res.status === 204) return null;
  return res.json() as Promise<T>
}

/** GET /health — único endpoint que usa hoy el frontend. */
export async function checkHealth(signal?: AbortSignal): Promise<boolean> {
  try {
    const data = await apiGet<{ status: string }>('/health', signal)
    return data.status === 'ok'
  } catch {
    return false
  }
}
