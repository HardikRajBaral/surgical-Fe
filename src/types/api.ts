import type { CustomerType } from '../lib/customerTypes'

export type InventoryStatus = 'AVAILABLE' | 'OUT_OF_STOCK'

export interface InventoryItem {
  id: string
  code: string
  productName: string
  country: string
  quantity: number
  price: number
  status: InventoryStatus
  createdAt: string
  updatedAt: string
}

export interface CreateInventoryInput {
  code: string
  productName: string
  country: string
  quantity: number
  price: number
  status: InventoryStatus
}

export interface CountryAnalytics {
  country: string
  skuCount: number
  availableCount: number
  outOfStockCount: number
  totalUnits: number
  stockValue: number
  unitsSold: number
  salesRevenue: number
}

export type UpdateInventoryInput = Partial<CreateInventoryInput>

export interface InvoiceLineItem {
  id: string
  invoiceId: string
  inventoryId: string | null
  productName: string
  unitPrice: number
  quantity: number
  lineTotal: number
}

export interface Invoice {
  id: string
  invoiceNumber: string
  vatNumber: string | null
  companyName: string
  customerName: string
  customerAddress: string | null
  customerType: string | null
  subtotal: number
  vatRate: number
  vatAmount: number
  totalAmount: number
  sellerName: string
  sellerAddress: string
  sellerVat: string | null
  sellerPhone: string | null
  trashedAt: string | null
  trashedBy: string | null
  trashReason: string | null
  trashOriginalNumber: string | null
  returnedAt: string | null
  returnedBy: string | null
  returnReason: string | null
  items: InvoiceLineItem[]
  createdAt: string
  updatedAt: string
}

export interface TrashInvoiceResponse {
  invoices: Invoice[]
  retentionDays: number
}

export interface TrashInvoiceInput {
  password: string
  reason?: string
}

export interface ReturnInvoiceInput {
  reason?: string
}

export interface CreateInvoiceItemInput {
  inventoryId: string
  quantity: number
}

export interface CreateInvoiceInput {
  invoiceNumber: string
  customerName: string
  companyName: string
  vatNumber?: string
  customerAddress?: string
  customerType?: CustomerType
  vatRate?: number
  items: CreateInvoiceItemInput[]
}

export interface HealthResponse {
  status: 'ok' | 'degraded'
  timestamp: string
  uptimeSeconds: number
  environment: string
  checks: {
    database: {
      status: 'up' | 'down'
      latencyMs: number
    }
  }
}

export interface ValidationIssueDetail {
  path: string
  message: string
  code: string
}

export interface ApiErrorBody {
  error: {
    code: string
    message: string
    details?: ValidationIssueDetail[]
  }
  requestId?: string
}

export interface AuthUser {
  id: string
  username: string
}

export interface AuthTokens {
  accessToken: string
  accessTokenExpiresAt: string
  refreshToken: string
  refreshTokenExpiresAt: string
}

export interface LoginResponse extends AuthTokens {
  user: AuthUser
}

