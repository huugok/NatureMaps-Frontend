import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { AppProvider } from '../context/AppContext'
import { AuthProvider } from '../context/AuthContext'
import type { AccountUser, SessionUser } from '../types/auth'

/** Cuenta personal con sesión iniciada: la que usan por defecto los tests de la app. */
export const TEST_USER: AccountUser = { kind: 'user', id: 1, name: 'Paseante', email: 'paseante@test.es', role: 'usuario' }
export const TEST_TEACHER: AccountUser = { kind: 'user', id: 2, name: 'Profe', email: 'profe@test.es', role: 'profesor' }

/**
 * Renderiza dentro de un router en memoria, del estado global de la app y de la sesión.
 * Por defecto con una cuenta personal iniciada; `user: null` para probar sin sesión.
 * Con `user` fijado no se consulta /auth/me.
 */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/', user = TEST_USER }: { route?: string | { pathname: string; state?: unknown }; user?: SessionUser | null } = {},
) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AppProvider>
        <AuthProvider initialUser={user}>{ui}</AuthProvider>
      </AppProvider>
    </MemoryRouter>,
  )
}
