import { useContext } from 'react'
import { AuthContext, type AuthState } from './authState'

/** Sin <AuthProvider> (tests aislados de componentes) no hay sesión. */
const fallback: AuthState = {
  user: null,
  signIn: () => {},
  choosingMode: false,
  endModeChoice: () => {},
  startModeChoice: () => {},
  rememberMode: () => {},
  signOut: async () => {},
}

export function useAuth() {
  return useContext(AuthContext) ?? fallback
}
