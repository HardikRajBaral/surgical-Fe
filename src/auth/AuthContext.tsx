import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { authApi } from '../lib/api'
import {
  AUTH_LOGOUT_EVENT,
  clearTokens,
  getRefreshToken,
  hasSession,
  saveTokens,
} from '../lib/token-store'
import type { AuthUser } from '../types/api'
import { AuthContext, type AuthContextValue } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  // Starting `true` only when there is a stored session avoids a synchronous
  // setState inside the effect below.
  const [initializing, setInitializing] = useState(() => hasSession())

  // Restore the session from stored tokens (refreshing them if necessary).
  useEffect(() => {
    let active = true

    if (!hasSession()) return

    authApi
      .me()
      .then((currentUser) => {
        if (active) setUser(currentUser)
      })
      .catch(() => {
        if (!active) return
        clearTokens()
        setUser(null)
      })
      .finally(() => {
        if (active) setInitializing(false)
      })

    return () => {
      active = false
    }
  }, [])

  // The API client broadcasts this when a refresh fails or a request is
  // rejected, so the UI drops straight back to the login screen.
  useEffect(() => {
    const handleLogout = () => setUser(null)
    window.addEventListener(AUTH_LOGOUT_EVENT, handleLogout)
    return () => window.removeEventListener(AUTH_LOGOUT_EVENT, handleLogout)
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const result = await authApi.login({ username, password })
    saveTokens(result)
    setUser(result.user)
  }, [])

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken()
    clearTokens()
    setUser(null)

    if (refreshToken) {
      try {
        await authApi.logout(refreshToken)
      } catch {
        // Best effort: the local session is already gone.
      }
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ user, initializing, login, logout }),
    [user, initializing, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
