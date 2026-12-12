import { createContext } from 'react'
import type { AuthUser } from '../types/api'

export interface AuthContextValue {
  user: AuthUser | null
  /** True while the stored session is being validated on first load. */
  initializing: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
