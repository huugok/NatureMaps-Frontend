import { useContext } from 'react'
import { AuthContext, type AuthState } from './authState'

/** Sin <AuthProvider> (tests aislados de componentes) no hay sesión. */
const fallback: AuthState = {
  user: null,
  signIn: () => {},
  rememberMode: () => {},
  signOut: async () => {},
}

export function useAuth() {
  return useContext(AuthContext) ?? fallback
}
