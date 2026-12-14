import type {
  ApiErrorBody,
  AuthTokens,
  AuthUser,
  CountryAnalytics,
  CreateInventoryInput,
  CreateInvoiceInput,
  HealthResponse,
  InventoryItem,
  Invoice,
  LoginResponse,
  ReturnInvoiceInput,
  TrashInvoiceInput,
  TrashInvoiceResponse,
  UpdateInventoryInput,
  ValidationIssueDetail,
} from '../types/api'
import {
  broadcastLogout,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from './token-store'

const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''
const API_BASE = rawBaseUrl.replace(/\/+$/, '')

/** Structured error thrown when the backend returns a non-2xx JSON error payload. */
export class ApiClientError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: ValidationIssueDetail[]

  constructor(
    status: number,
    message: string,
    code = 'REQUEST_FAILED',
    details?: ValidationIssueDetail[],
  ) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = code
    this.details = details
  }
}

interface RequestOptions {
  /** Do not attach the access token (login/refresh endpoints). */
  skipAuth?: boolean
  /** Do not attempt a token refresh on 401. */
  skipRefresh?: boolean
}

let refreshInFlight: Promise<AuthTokens | null> | null = null

/**
 * Exchanges the stored refresh token for a new access/refresh pair.
 * Concurrent 401s share one refresh request.
 */
async function refreshTokens(): Promise<AuthTokens | null> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return null

  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const tokens = await request<AuthTokens>(
          '/api/v1/auth/refresh',
          {
            method: 'POST',
            body: JSON.stringify({ refreshToken }),
          },
          { skipAuth: true, skipRefresh: true },
        )
        saveTokens(tokens)
        return tokens
      } catch {
        clearTokens()
        broadcastLogout()
        return null
      } finally {
        refreshInFlight = null
      }
    })()
  }

  return refreshInFlight
}

async function request<T>(
  path: string,
  init?: RequestInit,
  options: RequestOptions = {},
): Promise<T> {
  const url = `${API_BASE}${path}`

  const send = (): Promise<Response> => {
    const headers = new Headers(init?.headers)

    if (init?.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }

    if (!options.skipAuth) {
      const token = getAccessToken()
      if (token) headers.set('Authorization', `Bearer ${token}`)
    }

    return fetch(url, { ...init, headers })
  }

  let response: Response
  try {
    response = await send()
  } catch {
    throw new ApiClientError(
      0,
      'Unable to reach the backend server. Ensure surgical-BE is running on port 4000.',
      'NETWORK_ERROR',
    )
  }

  // Access token expired: refresh once, then replay the request.
  if (
    response.status === 401 &&
    !options.skipAuth &&
    !options.skipRefresh &&
    getRefreshToken()
  ) {
    const tokens = await refreshTokens()
    if (tokens) {
      try {
        response = await send()
      } catch {
        throw new ApiClientError(
          0,
          'Unable to reach the backend server. Ensure surgical-BE is running on port 4000.',
          'NETWORK_ERROR',
        )
      }
    }
  }

  // Still unauthorized: the session is dead, send the user back to login.
  if (response.status === 401 && !options.skipAuth) {
    clearTokens()
    broadcastLogout()
  }

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  const isJson = contentType.includes('application/json')
  const data = isJson ? await response.json() : null

  if (!response.ok) {
    const errBody = data as ApiErrorBody | null
    const message =
      errBody?.error?.message ?? `Request failed with status ${response.status}`
    const code = errBody?.error?.code ?? 'HTTP_ERROR'
    const details = Array.isArray(errBody?.error?.details)
      ? errBody.error.details
      : undefined
    throw new ApiClientError(response.status, message, code, details)
  }

  return data as T
}

export const authApi = {
  login: (input: { username: string; password: string }) =>
    request<LoginResponse>(
      '/api/v1/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      { skipAuth: true, skipRefresh: true },
    ),
  me: () => request<AuthUser>('/api/v1/auth/me'),
  logout: (refreshToken: string) =>
    request<void>(
      '/api/v1/auth/logout',
      {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      },
      { skipAuth: true, skipRefresh: true },
    ),
  logoutAll: () =>
    request<void>('/api/v1/auth/logout-all', { method: 'POST' }),
}

export const healthApi = {
  check: () =>
    request<HealthResponse>('/health', undefined, {
      skipAuth: true,
      skipRefresh: true,
    }),
}

export interface InventoryListParams {
  search?: string
  status?: InventoryItem['status']
  country?: string
}

export const inventoryApi = {
  list: (params?: InventoryListParams) => {
    const query = new URLSearchParams()
    if (params?.search?.trim()) query.set('search', params.search.trim())
    if (params?.status) query.set('status', params.status)
    if (params?.country?.trim()) query.set('country', params.country.trim())
    const qs = query.toString()
    return request<InventoryItem[]>(`/api/v1/inventory${qs ? `?${qs}` : ''}`)
  },
  countryAnalytics: () =>
    request<CountryAnalytics[]>('/api/v1/inventory/analytics/countries'),
  get: (id: string) => request<InventoryItem>(`/api/v1/inventory/${id}`),
  create: (input: CreateInventoryInput) =>
    request<InventoryItem>('/api/v1/inventory', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  update: (id: string, input: UpdateInventoryInput) =>
    request<InventoryItem>(`/api/v1/inventory/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    request<void>(`/api/v1/inventory/${id}`, {
      method: 'DELETE',
    }),
}

export const invoiceApi = {
  list: () => request<Invoice[]>('/api/v1/invoices'),
  trash: () => request<TrashInvoiceResponse>('/api/v1/invoices/trash'),
  get: (id: string) => request<Invoice>(`/api/v1/invoices/${id}`),
  create: (input: CreateInvoiceInput) =>
    request<Invoice>('/api/v1/invoices', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  trashInvoice: (id: string, input: TrashInvoiceInput) =>
    request<Invoice>(`/api/v1/invoices/${id}/trash`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  restore: (id: string) =>
    request<Invoice>(`/api/v1/invoices/${id}/restore`, {
      method: 'POST',
    }),
  returnInvoice: (id: string, input: ReturnInvoiceInput = {}) =>
    request<Invoice>(`/api/v1/invoices/${id}/return`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
}
