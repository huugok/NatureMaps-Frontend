import { createContext } from 'react'
import type { Mode } from '../types'
import type { Language } from '../types/language'
import type { StringKey } from '../i18n/strings'
import type { UserPreferences } from '../services/userPreferences'

export interface AppState {
  mode: Mode | null
  setMode: (mode: Mode | null) => void
  lang: Language
  setLang: (lang: Language) => void
  preferences: UserPreferences
  updatePreferences: (preferences: Partial<UserPreferences>) => void
  resetPreferences: () => void
  t: (key: StringKey, vars?: Record<string, string | number>) => string
}

export const AppContext = createContext<AppState | null>(null)
