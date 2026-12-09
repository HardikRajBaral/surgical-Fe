import type {
  ApiErrorBody,
  CountryAnalytics,
  CreateInventoryInput,
  CreateInvoiceInput,
  HealthResponse,
  InventoryItem,
  Invoice,
  UpdateInventoryInput,
  ValidationIssueDetail,
} from '../types/api'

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`
  const headers = new Headers(init?.headers)

  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(url, { ...init, headers })
  } catch {
    throw new ApiClientError(
      0,
      'Unable to reach the backend server. Ensure surgical-BE is running on port 4000.',
      'NETWORK_ERROR',
    )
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

export const healthApi = {
  check: () => request<HealthResponse>('/health'),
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
  get: (id: string) => request<Invoice>(`/api/v1/invoices/${id}`),
  create: (input: CreateInvoiceInput) =>
    request<Invoice>('/api/v1/invoices', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    request<void>(`/api/v1/invoices/${id}`, {
      method: 'DELETE',
    }),
}

