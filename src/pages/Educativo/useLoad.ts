import { useCallback, useEffect, useState } from 'react'
import { EducationError } from '../../services/education'

export interface Loaded<T> {
  data: T | null
  error: string | null
  loading: boolean
  reload: () => void
  /** Sustituye los datos sin volver a pedirlos (tras guardar un cambio). */
  setData: (data: T) => void
}

/** Carga datos del backend al montar y cuando cambia `key`; devuelve el mensaje de error del servidor. */
export function useLoad<T>(loader: () => Promise<T>, key: string): Loaded<T> {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({ key, data: null, error: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    loader()
      .then((data) => { if (!cancelled) setState({ key, data, error: null }) })
      .catch((error: unknown) => {
        if (!cancelled) setState({ key, data: null, error: error instanceof EducationError ? error.message : 'No se pudo cargar. Inténtalo de nuevo.' })
      })
    return () => { cancelled = true }
    // `loader` se recrea en cada render: la carga depende solo de la clave y de los reintentos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  const reload = useCallback(() => setAttempt((value) => value + 1), [])
  const setData = useCallback((data: T) => setState((current) => ({ ...current, data, error: null })), [])
  const current = state.key === key
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: !current || (state.data === null && state.error === null),
    reload,
    setData,
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof EducationError ? error.message : 'No se pudo guardar. Inténtalo de nuevo.'
}
