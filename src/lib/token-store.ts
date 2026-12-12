import type { AuthTokens } from '../types/api'

const ACCESS_TOKEN_KEY = 'surgical.auth.accessToken'
const REFRESH_TOKEN_KEY = 'surgical.auth.refreshToken'

/** Fired when the client can no longer authenticate (e.g. refresh failed). */
export const AUTH_LOGOUT_EVENT = 'surgical:auth-logout'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage can be unavailable (private mode/quota); the session still works
    // for the current page via the in-memory value below.
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

let accessToken = read(ACCESS_TOKEN_KEY)
let refreshToken = read(REFRESH_TOKEN_KEY)

export function getAccessToken(): string | null {
  return accessToken ?? read(ACCESS_TOKEN_KEY)
}

export function getRefreshToken(): string | null {
  return refreshToken ?? read(REFRESH_TOKEN_KEY)
}

export function saveTokens(tokens: AuthTokens): void {
  accessToken = tokens.accessToken
  refreshToken = tokens.refreshToken
  write(ACCESS_TOKEN_KEY, tokens.accessToken)
  write(REFRESH_TOKEN_KEY, tokens.refreshToken)
}

export function clearTokens(): void {
  accessToken = null
  refreshToken = null
  remove(ACCESS_TOKEN_KEY)
  remove(REFRESH_TOKEN_KEY)
}

export function hasSession(): boolean {
  return Boolean(getAccessToken() || getRefreshToken())
}

/** Notifies the auth provider that the session ended. */
export function broadcastLogout(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT))
  }
}
