import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react'
import { invoiceApi } from '../lib/api'
import {
  formatDate,
  formatMoney,
  formatNumber,
  round2,
} from '../lib/format'
import { CUSTOMER_TYPES, type CustomerType } from '../lib/customerTypes'
import { getCurrentNepaliFiscalYear } from '../lib/fiscalYear'
import type { CreateInvoiceInput, InventoryItem, Invoice } from '../types/api'
import { ErrorBanner } from './ErrorBanner'
import { InvoicePrintSheet } from './InvoicePrintSheet'
import { Modal } from './Modal'

interface InvoicesViewProps {
  invoices: Invoice[]
  inventory: InventoryItem[]
  loading: boolean
  onRefresh: () => Promise<void>
}

interface DraftLineItem {
  key: string
  inventoryId: string
  quantity: string
}

function suggestInvoiceNumber(existingInvoices: Invoice[]): string {
  const { prefix } = getCurrentNepaliFiscalYear()

  let highestSequence = 0
  for (const invoice of existingInvoices) {
    const number = invoice.trashOriginalNumber ?? invoice.invoiceNumber
    if (!number.startsWith(prefix)) continue

    const sequence = Number.parseInt(number.slice(prefix.length), 10)
    if (Number.isFinite(sequence) && sequence > highestSequence) {
      highestSequence = sequence
    }
  }

  return `${prefix}${String(highestSequence + 1).padStart(2, '0')}`
}

type InvoiceTab = 'active' | 'trash'

function displayInvoiceNumber(invoice: Invoice): string {
  return invoice.trashOriginalNumber ?? invoice.invoiceNumber
}

function trashExpiry(trashedAt: string | null, retentionDays: number): string {
  if (!trashedAt) return '—'
  const expires = new Date(trashedAt)
  if (Number.isNaN(expires.getTime())) return '—'
  expires.setDate(expires.getDate() + retentionDays)
  return formatDate(expires.toISOString())
}

export function InvoicesView({
  invoices,
  inventory,
  loading,
  onRefresh,
}: InvoicesViewProps) {
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<InvoiceTab>('active')
  const [notice, setNotice] = useState('')

  const [trashInvoices, setTrashInvoices] = useState<Invoice[]>([])
  const [trashRetentionDays, setTrashRetentionDays] = useState(90)
  const [trashLoading, setTrashLoading] = useState(true)
  const [trashListError, setTrashListError] = useState<unknown>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerAddress, setCustomerAddress] = useState('')
  const [customerType, setCustomerType] = useState<CustomerType>('Retailer')
  const [vatNumber, setVatNumber] = useState('')
  const [vatRate, setVatRate] = useState('13')
  const [pickerSearch, setPickerSearch] = useState('')
  const [pickerInventoryId, setPickerInventoryId] = useState('')
  const [pickerQuantity, setPickerQuantity] = useState('1')
  const [draftItems, setDraftItems] = useState<DraftLineItem[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<unknown>(null)

  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null)
  const [trashTarget, setTrashTarget] = useState<Invoice | null>(null)
  const [trashPassword, setTrashPassword] = useState('')
  const [trashReason, setTrashReason] = useState('')
  const [trashing, setTrashing] = useState(false)
  const [trashError, setTrashError] = useState<unknown>(null)

  const [returnTarget, setReturnTarget] = useState<Invoice | null>(null)
  const [returnReason, setReturnReason] = useState('')
  const [returning, setReturning] = useState(false)
  const [returnError, setReturnError] = useState<unknown>(null)

  const loadTrash = useCallback(async () => {
    setTrashLoading(true)
    setTrashListError(null)
    try {
      const result = await invoiceApi.trash()
      setTrashInvoices(result.invoices)
      setTrashRetentionDays(result.retentionDays)
    } catch (err) {
      setTrashListError(err)
    } finally {
      setTrashLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    invoiceApi
      .trash()
      .then((result) => {
        if (!active) return
        setTrashInvoices(result.invoices)
        setTrashRetentionDays(result.retentionDays)
        setTrashListError(null)
      })
      .catch((err) => {
        if (active) setTrashListError(err)
      })
      .finally(() => {
        if (active) setTrashLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const inventoryById = useMemo(
    () => new Map(inventory.map((item) => [item.id, item])),
    [inventory],
  )

  const inStockItems = useMemo(
    () => inventory.filter((item) => item.quantity > 0),
    [inventory],
  )

  const matchingInStockItems = useMemo(() => {
    const query = pickerSearch.trim().toLowerCase()
    if (!query) return inStockItems
    return inStockItems.filter(
      (item) =>
        item.productName.toLowerCase().includes(query) ||
        item.code.toLowerCase().includes(query) ||
        (item.country ?? '').toLowerCase().includes(query),
    )
  }, [inStockItems, pickerSearch])

  const cartQtyByInventoryId = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of draftItems) {
      const qty = Number(row.quantity)
      if (Number.isFinite(qty) && qty > 0) {
        map.set(row.inventoryId, (map.get(row.inventoryId) ?? 0) + qty)
      }
    }
    return map
  }, [draftItems])

  const selectedPickerProduct = pickerInventoryId
    ? inventoryById.get(pickerInventoryId)
    : undefined
  const selectedPickerRemaining = selectedPickerProduct
    ? selectedPickerProduct.quantity -
      (cartQtyByInventoryId.get(selectedPickerProduct.id) ?? 0)
    : 0
  const parsedPickerQty = Number(pickerQuantity)
  const pickerExceedsStock = Boolean(
    selectedPickerProduct &&
      pickerQuantity.trim() !== '' &&
      Number.isFinite(parsedPickerQty) &&
      parsedPickerQty > selectedPickerRemaining,
  )
  const hasOverstockInCart = draftItems.some((row) => {
    const product = inventoryById.get(row.inventoryId)
    const qty = Number(row.quantity)
    return Boolean(product && Number.isFinite(qty) && qty > product.quantity)
  })

  const visibleInvoices = tab === 'active' ? invoices : trashInvoices

  const filteredInvoices = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return visibleInvoices
    return visibleInvoices.filter(
      (inv) =>
        displayInvoiceNumber(inv).toLowerCase().includes(query) ||
        inv.companyName.toLowerCase().includes(query) ||
        inv.customerName.toLowerCase().includes(query) ||
        (inv.vatNumber ?? '').toLowerCase().includes(query) ||
        (inv.customerType ?? '').toLowerCase().includes(query),
    )
  }, [visibleInvoices, search])

  const draftSummary = useMemo(() => {
    let subtotal = 0
    for (const row of draftItems) {
      const product = inventoryById.get(row.inventoryId)
      const qty = Number(row.quantity)
      if (product && Number.isFinite(qty) && qty > 0) {
        subtotal += round2(product.price * qty)
      }
    }
    subtotal = round2(subtotal)
    const parsedVat = Number(vatRate)
    const effectiveVatRate =
      vatRate !== '' && Number.isFinite(parsedVat) ? parsedVat : 13
    const vatAmount = round2(subtotal * (effectiveVatRate / 100))
    const totalAmount = round2(subtotal + vatAmount)
    return { subtotal, vatRate: effectiveVatRate, vatAmount, totalAmount }
  }, [draftItems, inventoryById, vatRate])

  function openCreateModal() {
    setInvoiceNumber(suggestInvoiceNumber([...invoices, ...trashInvoices]))
    setCompanyName('')
    setCustomerName('')
    setCustomerAddress('')
    setCustomerType('Retailer')
    setVatNumber('')
    setVatRate('13')
    setPickerSearch('')
    setPickerInventoryId('')
    setPickerQuantity('1')
    setDraftItems([])
    setFormError(null)
    setCreateOpen(true)
  }

  function handleAddSelectedProduct() {
    setFormError(null)
    if (!selectedPickerProduct) {
      setFormError(new Error('Please select a product to add.'))
      return
    }

    const qtyToAdd = Number(pickerQuantity)
    if (!Number.isInteger(qtyToAdd) || qtyToAdd < 1) {
      setFormError(new Error('Quantity to add must be at least 1.'))
      return
    }

    if (qtyToAdd > selectedPickerRemaining) {
      setFormError(
        new Error(
          `Only ${selectedPickerRemaining} remaining in stock for "${selectedPickerProduct.productName}".`,
        ),
      )
      return
    }

    setDraftItems((prev) => {
      const existing = prev.find(
        (row) => row.inventoryId === selectedPickerProduct.id,
      )
      if (existing) {
        const nextQty = Math.min(
          selectedPickerProduct.quantity,
          (Number(existing.quantity) || 0) + qtyToAdd,
        )
        return prev.map((row) =>
          row.key === existing.key ? { ...row, quantity: String(nextQty) } : row,
        )
      }
      return [
        ...prev,
        {
          key: crypto.randomUUID(),
          inventoryId: selectedPickerProduct.id,
          quantity: String(qtyToAdd),
        },
      ]
    })

    setPickerSearch('')
    setPickerInventoryId('')
    setPickerQuantity('1')
  }

  function updateDraftQuantity(key: string, nextQuantity: string) {
    setDraftItems((prev) =>
      prev.map((row) =>
        row.key === key ? { ...row, quantity: nextQuantity } : row,
      ),
    )
  }

  function stepDraftQuantity(
    key: string,
    delta: number,
    maxStock: number,
  ) {
    setDraftItems((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row
        const current = Number(row.quantity) || 1
        const next = Math.max(1, Math.min(maxStock, current + delta))
        return { ...row, quantity: String(next) }
      }),
    )
  }

  function removeDraftRow(key: string) {
    setDraftItems((prev) => prev.filter((row) => row.key !== key))
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)

    if (!invoiceNumber.trim() || !companyName.trim() || !customerName.trim()) {
      setFormError(
        new Error('Invoice number, company name, and buyer name are required.'),
      )
      return
    }

    const parsedVat = Number(vatRate)
    if (
      vatRate.trim() !== '' &&
      (!Number.isFinite(parsedVat) || parsedVat < 0 || parsedVat > 100)
    ) {
      setFormError(new Error('VAT rate must be between 0 and 100.'))
      return
    }

    if (draftItems.length === 0) {
      setFormError(new Error('Add at least one product line item.'))
      return
    }

    const parsedItems: CreateInvoiceInput['items'] = []
    const totalsByInventory = new Map<string, number>()

    for (const row of draftItems) {
      if (!row.inventoryId) {
        setFormError(new Error('Please select a product for every line item.'))
        return
      }
      const qty = Number(row.quantity)
      if (!Number.isInteger(qty) || qty < 1) {
        setFormError(new Error('Line item quantity must be at least 1.'))
        return
      }
      parsedItems.push({ inventoryId: row.inventoryId, quantity: qty })
      totalsByInventory.set(
        row.inventoryId,
        (totalsByInventory.get(row.inventoryId) ?? 0) + qty,
      )
    }

    for (const [inventoryId, requestedQty] of totalsByInventory) {
      const product = inventoryById.get(inventoryId)
      if (product && requestedQty > product.quantity) {
        setFormError(
          new Error(
            `Requested ${requestedQty} of "${product.productName}", but only ${product.quantity} in stock.`,
          ),
        )
        return
      }
    }

    const payload: CreateInvoiceInput = {
      invoiceNumber: invoiceNumber.trim(),
      companyName: companyName.trim(),
      customerName: customerName.trim(),
      customerAddress: customerAddress.trim() || undefined,
      customerType,
      vatNumber: vatNumber.trim() || undefined,
      vatRate: vatRate.trim() === '' ? undefined : parsedVat,
      items: parsedItems,
    }

    setSubmitting(true)
    try {
      const created = await invoiceApi.create(payload)
      setCreateOpen(false)
      await onRefresh()
      setSelectedInvoice(created)
    } catch (err) {
      setFormError(err)
    } finally {
      setSubmitting(false)
    }
  }

  function openTrashModal(invoice: Invoice) {
    setSelectedInvoice(null)
    setTrashTarget(invoice)
    setTrashPassword('')
    setTrashReason('')
    setTrashError(null)
  }

  async function handleConfirmTrash(event: FormEvent) {
    event.preventDefault()
    if (!trashTarget) return
    setTrashError(null)

    if (!trashPassword.trim()) {
      setTrashError(new Error('Enter your login password to move this invoice to Trash.'))
      return
    }

    setTrashing(true)
    try {
      await invoiceApi.trashInvoice(trashTarget.id, {
        password: trashPassword,
        reason: trashReason.trim() || undefined,
      })
      setTrashTarget(null)
      setTrashPassword('')
      setTrashReason('')
      setNotice(
        `Invoice ${displayInvoiceNumber(trashTarget)} moved to Trash. It can be restored for ${trashRetentionDays} days.`,
      )
      setTab('trash')
      await Promise.all([onRefresh(), loadTrash()])
    } catch (err) {
      setTrashError(err)
    } finally {
      setTrashing(false)
    }
  }

  async function handleRestore(invoice: Invoice) {
    setTrashListError(null)
    setNotice('')
    try {
      await invoiceApi.restore(invoice.id)
      setSelectedInvoice(null)
      setNotice(`Invoice ${displayInvoiceNumber(invoice)} restored to the active list.`)
      setTab('active')
      await Promise.all([onRefresh(), loadTrash()])
    } catch (err) {
      setTrashListError(err)
    }
  }

  function openReturnModal(invoice: Invoice) {
    setSelectedInvoice(null)
    setReturnTarget(invoice)
    setReturnReason('')
    setReturnError(null)
  }

  async function handleConfirmReturn(event: FormEvent) {
    event.preventDefault()
    if (!returnTarget) return
    setReturnError(null)
    setReturning(true)
    try {
      await invoiceApi.returnInvoice(returnTarget.id, {
        reason: returnReason.trim() || undefined,
      })
      setNotice(
        `Invoice ${displayInvoiceNumber(returnTarget)} returned. Its item quantities were added back to inventory.`,
      )
      setReturnTarget(null)
      setReturnReason('')
      await onRefresh()
    } catch (err) {
      setReturnError(err)
    } finally {
      setReturning(false)
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-neutral-900">
            Invoices
          </h2>
          <p className="text-sm text-neutral-500">
            Issue VAT invoices and automatically deduct inventory stock.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={inStockItems.length === 0}
          title={
            inStockItems.length === 0
              ? 'Add available inventory items before creating an invoice'
              : undefined
          }
          className="inline-flex items-center justify-center rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          + Create Invoice
        </button>
      </div>

      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <p>{notice}</p>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-xs font-medium text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-50 p-0.5">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'active'
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Active
            <span className="ml-1.5 font-mono text-xs text-neutral-400">
              {invoices.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('trash')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              tab === 'trash'
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Trash
            <span className="ml-1.5 font-mono text-xs text-neutral-400">
              {trashInvoices.length}
            </span>
          </button>
        </div>

        <div className="flex-1 sm:max-w-md">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === 'active'
                ? 'Search invoices...'
                : 'Search Trash...'
            }
            className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none"
          />
        </div>
      </div>

      {tab === 'trash' && (
        <p className="text-xs text-neutral-500">
          Trashed invoices are permanently removed after{' '}
          <span className="font-medium text-neutral-700">
            {trashRetentionDays} days
          </span>
          . Restore anything you still need before then.
        </p>
      )}

      {tab === 'trash' && Boolean(trashListError) && (
        <ErrorBanner
          error={trashListError}
          onDismiss={() => setTrashListError(null)}
        />
      )}

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        {(tab === 'active' ? loading : trashLoading) &&
        visibleInvoices.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-neutral-500">
            {tab === 'active' ? 'Loading invoices...' : 'Loading Trash...'}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-neutral-900">
              {visibleInvoices.length === 0
                ? tab === 'active'
                  ? 'No invoices created yet'
                  : 'Trash is empty'
                : 'No matching invoices'}
            </p>
            <p className="text-xs text-neutral-500">
              {visibleInvoices.length === 0
                ? tab === 'active'
                  ? inStockItems.length === 0
                    ? 'Add inventory items with stock > 0 to create your first invoice.'
                    : 'Create an invoice to bill a customer and update stock levels.'
                  : 'Deleted invoices will appear here and can be restored during the retention period.'
                : 'Try a different search term.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/70 text-xs font-medium uppercase tracking-wider text-neutral-500">
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Buyer / Company</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                  <th className="px-4 py-3 text-right">VAT</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">
                    {tab === 'active' ? 'Date' : 'Trashed / Expires'}
                  </th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filteredInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className={`hover:bg-neutral-50/80 transition-colors ${
                      inv.returnedAt || inv.trashedAt ? 'opacity-75' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-xs font-medium text-neutral-900 whitespace-nowrap">
                      <div>{displayInvoiceNumber(inv)}</div>
                      {inv.returnedAt && !inv.trashedAt && (
                        <span className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                          Returned
                        </span>
                      )}
                      {inv.trashedAt && (
                        <span className="mt-1 inline-flex rounded-full bg-neutral-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-600">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-neutral-900">
                        {inv.companyName}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {inv.customerType ? `${inv.customerType} · ` : ''}
                        {inv.customerName}
                        {inv.vatNumber ? ` · VAT ${inv.vatNumber}` : ''}
                      </div>
                      {tab === 'trash' && inv.trashedBy && (
                        <div className="mt-0.5 text-[11px] text-neutral-400">
                          Deleted by {inv.trashedBy}
                          {inv.trashReason ? ` · ${inv.trashReason}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-600 whitespace-nowrap">
                      {inv.items.length}{' '}
                      {inv.items.length === 1 ? 'item' : 'items'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                      {formatMoney(inv.subtotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                      {formatMoney(inv.vatAmount)}{' '}
                      <span className="text-xs text-neutral-400">
                        ({inv.vatRate}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-neutral-900 whitespace-nowrap">
                      {formatMoney(inv.totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-500 whitespace-nowrap">
                      {tab === 'active' ? (
                        formatDate(inv.createdAt)
                      ) : (
                        <>
                          <div>
                            {inv.trashedAt ? formatDate(inv.trashedAt) : '—'}
                          </div>
                          <div className="text-[11px] text-neutral-400">
                            Expires{' '}
                            {trashExpiry(inv.trashedAt, trashRetentionDays)}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setSelectedInvoice(inv)}
                        className="rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                      >
                        View
                      </button>
                      {tab === 'trash' && (
                        <button
                          type="button"
                          onClick={() => void handleRestore(inv)}
                          className="rounded-md border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        >
                          Restore
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        title="Create Invoice"
        subtitle="Totals, VAT, seller info, and stock deduction are finalized atomically on the server."
        onClose={() => setCreateOpen(false)}
        size="xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-5">
          <ErrorBanner error={formError} onDismiss={() => setFormError(null)} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="inv-num"
                className="block text-xs font-medium text-neutral-700"
              >
                Invoice Number
              </label>
              <input
                id="inv-num"
                type="text"
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder={`${getCurrentNepaliFiscalYear().prefix}01`}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
              <p className="text-[11px] text-neutral-400">
                Fiscal year {getCurrentNepaliFiscalYear().label}; numbering
                resets at Shrawan 1.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-vat-rate"
                className="block text-xs font-medium text-neutral-700"
              >
                VAT Rate (%)
              </label>
              <input
                id="inv-vat-rate"
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={vatRate}
                onChange={(e) => setVatRate(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono tabular-nums text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-company"
                className="block text-xs font-medium text-neutral-700"
              >
                Buyer Company Name
              </label>
              <input
                id="inv-company"
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="City Hospital Pvt. Ltd."
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-customer"
                className="block text-xs font-medium text-neutral-700"
              >
                Buyer / Contact Name
              </label>
              <input
                id="inv-customer"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Dr. Aarav Sharma"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="inv-address"
                className="block text-xs font-medium text-neutral-700"
              >
                Buyer Address{' '}
                <span className="font-normal text-neutral-400">(optional)</span>
              </label>
              <textarea
                id="inv-address"
                rows={2}
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                placeholder="Lazimpat, Kathmandu"
                className="w-full resize-y rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-type"
                className="block text-xs font-medium text-neutral-700"
              >
                Buyer Type
              </label>
              <select
                id="inv-type"
                value={customerType}
                onChange={(e) => setCustomerType(e.target.value as CustomerType)}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              >
                {CUSTOMER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-vat-num"
                className="block text-xs font-medium text-neutral-700"
              >
                Buyer VAT Number{' '}
                <span className="font-normal text-neutral-400">(optional)</span>
              </label>
              <input
                id="inv-vat-num"
                type="text"
                value={vatNumber}
                onChange={(e) => setVatNumber(e.target.value)}
                placeholder="600123456"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <label
                htmlFor="inv-product-picker"
                className="block text-xs font-semibold uppercase tracking-wider text-neutral-500"
              >
                Add Product
              </label>
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => {
                  setPickerSearch(e.target.value)
                  if (
                    pickerInventoryId &&
                    !inStockItems
                      .filter((item) => {
                        const q = e.target.value.trim().toLowerCase()
                        return (
                          !q ||
                          item.productName.toLowerCase().includes(q) ||
                          item.code.toLowerCase().includes(q) ||
                          (item.country ?? '').toLowerCase().includes(q)
                        )
                      })
                      .some((item) => item.id === pickerInventoryId)
                  ) {
                    setPickerInventoryId('')
                  }
                }}
                placeholder="Search inventory by name, code, or country..."
                aria-label="Search inventory products to add"
                className="w-full sm:w-72 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5">
              <div className="flex-1">
                <select
                  id="inv-product-picker"
                  value={pickerInventoryId}
                  onChange={(e) => {
                    setPickerInventoryId(e.target.value)
                    setPickerQuantity('1')
                    setFormError(null)
                  }}
                  className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                >
                  <option value="">
                    {matchingInStockItems.length === 0
                      ? 'No matching products in stock'
                      : pickerSearch.trim()
                        ? `Select from ${matchingInStockItems.length} matching products...`
                        : 'Select a product to add...'}
                  </option>
                  {matchingInStockItems.map((item) => {
                    const inCart = cartQtyByInventoryId.get(item.id) ?? 0
                    const remaining = item.quantity - inCart
                    return (
                      <option
                        key={item.id}
                        value={item.id}
                        disabled={remaining <= 0}
                      >
                        [{item.code}] {item.productName} —{' '}
                        {formatMoney(item.price)} ({remaining} available)
                      </option>
                    )
                  })}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  step={1}
                  disabled={!selectedPickerProduct}
                  value={pickerQuantity}
                  onChange={(e) => {
                    setPickerQuantity(e.target.value)
                    setFormError(null)
                  }}
                  aria-label="Quantity to add"
                  className={`w-20 rounded-md border bg-white px-2.5 py-2 text-center font-mono tabular-nums text-sm disabled:bg-neutral-100 disabled:text-neutral-400 focus:outline-none ${
                    pickerExceedsStock
                      ? 'border-rose-400 text-rose-700 focus:border-rose-600'
                      : 'border-neutral-300 text-neutral-900 focus:border-neutral-900'
                  }`}
                />

                <button
                  type="button"
                  disabled={
                    !selectedPickerProduct || selectedPickerRemaining <= 0
                  }
                  onClick={handleAddSelectedProduct}
                  className="shrink-0 rounded-md bg-neutral-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>

            {pickerExceedsStock && selectedPickerProduct && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                Insufficient stock for &ldquo;{selectedPickerProduct.productName}
                &rdquo;: only {formatNumber(selectedPickerRemaining)} remaining
                to add.
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Checkout Cart ({draftItems.length})
              </h3>
              {draftItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraftItems([])}
                  className="text-xs font-medium text-neutral-500 hover:text-neutral-900 cursor-pointer"
                >
                  Clear cart
                </button>
              )}
            </div>

            {draftItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50/70 px-4 py-6 text-center text-xs text-neutral-500">
                Cart is empty. Choose a product from the dropdown above and click{' '}
                <span className="font-medium text-neutral-700">+ Add</span>.
              </div>
            ) : (
              <div className="space-y-2">
                {draftItems.map((row) => {
                  const selectedProduct = inventoryById.get(row.inventoryId)
                  const qtyNum = Number(row.quantity)
                  const maxStock = selectedProduct?.quantity ?? 1
                  const exceedsStock = Boolean(
                    selectedProduct &&
                      Number.isFinite(qtyNum) &&
                      qtyNum > maxStock,
                  )
                  const lineTotal =
                    selectedProduct && Number.isFinite(qtyNum) && qtyNum > 0
                      ? round2(selectedProduct.price * qtyNum)
                      : 0

                  return (
                    <div
                      key={row.key}
                      className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border px-3 py-2.5 ${
                        exceedsStock
                          ? 'border-rose-300 bg-rose-50/70'
                          : 'border-neutral-200 bg-neutral-50/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-neutral-500">
                            {selectedProduct?.code}
                          </span>
                          <span className="truncate text-sm font-medium text-neutral-900">
                            {selectedProduct?.productName ?? 'Unknown item'}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500">
                          <span className="font-mono tabular-nums">
                            {selectedProduct
                              ? formatMoney(selectedProduct.price)
                              : '—'}
                          </span>{' '}
                          each · {formatNumber(maxStock)} in stock
                        </p>
                        {exceedsStock && (
                          <p
                            role="alert"
                            className="mt-1 text-xs font-medium text-rose-700"
                          >
                            Requested {formatNumber(qtyNum)} exceeds available
                            stock ({formatNumber(maxStock)} in stock).
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3">
                        <div className="inline-flex items-center rounded-md border border-neutral-300 bg-white">
                          <button
                            type="button"
                            disabled={qtyNum <= 1}
                            onClick={() =>
                              stepDraftQuantity(row.key, -1, maxStock)
                            }
                            aria-label="Decrease quantity"
                            className="px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-35 cursor-pointer"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={row.quantity}
                            onChange={(e) => {
                              updateDraftQuantity(row.key, e.target.value)
                              setFormError(null)
                            }}
                            aria-label="Quantity"
                            className={`w-12 border-x border-neutral-200 bg-white py-1 text-center font-mono tabular-nums text-xs focus:outline-none ${
                              exceedsStock
                                ? 'text-rose-700 font-semibold'
                                : 'text-neutral-900'
                            }`}
                          />
                          <button
                            type="button"
                            disabled={qtyNum >= maxStock}
                            onClick={() =>
                              stepDraftQuantity(row.key, 1, maxStock)
                            }
                            aria-label="Increase quantity"
                            className="px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-35 cursor-pointer"
                          >
                            +
                          </button>
                        </div>

                        <div className="w-24 text-right font-mono tabular-nums text-sm font-medium text-neutral-900">
                          {formatMoney(lineTotal)}
                        </div>

                        <button
                          type="button"
                          onClick={() => removeDraftRow(row.key)}
                          aria-label="Remove item from cart"
                          className="rounded px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatMoney(draftSummary.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>VAT ({draftSummary.vatRate}%)</span>
              <span className="font-mono tabular-nums">
                {formatMoney(draftSummary.vatAmount)}
              </span>
            </div>
            <div className="flex justify-between border-t border-neutral-200 pt-2 font-semibold text-neutral-900">
              <span>Estimated Total</span>
              <span className="font-mono tabular-nums">
                {formatMoney(draftSummary.totalAmount)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submitting || draftItems.length === 0 || hasOverstockInCart
              }
              className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Issue Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Invoice Detail / Print Modal */}
      <Modal
        open={Boolean(selectedInvoice)}
        title={
          selectedInvoice
            ? `Invoice ${displayInvoiceNumber(selectedInvoice)}`
            : 'Invoice'
        }
        subtitle={
          selectedInvoice?.trashedAt
            ? 'This is a trashed copy. Restore it before the retention period ends if you still need it.'
            : selectedInvoice?.returnedAt
              ? 'This invoice has been returned and its stock has been restored.'
              : 'Preview and print the tax invoice. Choose "Save as PDF" in the print dialog to download a copy.'
        }
        onClose={() => setSelectedInvoice(null)}
        size="xl"
        printable
      >
        {selectedInvoice && (
          <div className="space-y-4">
            <InvoicePrintSheet invoice={selectedInvoice} />

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-200 pt-3 no-print">
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Close
              </button>
              {selectedInvoice.trashedAt && (
                <button
                  type="button"
                  onClick={() => void handleRestore(selectedInvoice)}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                >
                  Restore Invoice
                </button>
              )}
              {!selectedInvoice.trashedAt && !selectedInvoice.returnedAt && (
                <button
                  type="button"
                  onClick={() => openReturnModal(selectedInvoice)}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  Return Invoice
                </button>
              )}
              {!selectedInvoice.trashedAt && (
                <button
                  type="button"
                  onClick={() => openTrashModal(selectedInvoice)}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  Move to Trash
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 cursor-pointer"
              >
                Print / Save PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Move to Trash (password-protected soft delete) */}
      <Modal
        open={Boolean(trashTarget)}
        title="Move Invoice to Trash"
        onClose={() => setTrashTarget(null)}
        size="md"
      >
        <form onSubmit={handleConfirmTrash} className="space-y-4">
          <ErrorBanner
            error={trashError}
            onDismiss={() => setTrashError(null)}
          />
          <p className="text-sm text-neutral-600">
            Move invoice{' '}
            <span className="font-mono font-medium text-neutral-900">
              {trashTarget ? displayInvoiceNumber(trashTarget) : ''}
            </span>{' '}
            for{' '}
            <span className="font-medium text-neutral-900">
              {trashTarget?.companyName}
            </span>{' '}
            to Trash?
          </p>
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            It can be restored for {trashRetentionDays} days. After that it is
            permanently deleted. Moving to Trash does not restore inventory
            stock; use Return Invoice for that.
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="trash-password"
              className="block text-xs font-medium text-neutral-700"
            >
              Login Password
            </label>
            <input
              id="trash-password"
              type="password"
              autoFocus
              autoComplete="current-password"
              value={trashPassword}
              onChange={(e) => setTrashPassword(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="trash-reason"
              className="block text-xs font-medium text-neutral-700"
            >
              Reason{' '}
              <span className="font-normal text-neutral-400">(optional)</span>
            </label>
            <textarea
              id="trash-reason"
              rows={2}
              value={trashReason}
              onChange={(e) => setTrashReason(e.target.value)}
              placeholder="Duplicate, cancelled sale, data entry error..."
              className="w-full resize-y rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setTrashTarget(null)}
              className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={trashing}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              {trashing ? 'Moving...' : 'Move to Trash'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Return Invoice */}
      <Modal
        open={Boolean(returnTarget)}
        title="Return Invoice"
        onClose={() => setReturnTarget(null)}
        size="md"
      >
        <form onSubmit={handleConfirmReturn} className="space-y-4">
          <ErrorBanner
            error={returnError}
            onDismiss={() => setReturnError(null)}
          />
          <p className="text-sm text-neutral-600">
            Return invoice{' '}
            <span className="font-mono font-medium text-neutral-900">
              {returnTarget ? displayInvoiceNumber(returnTarget) : ''}
            </span>{' '}
            for{' '}
            <span className="font-medium text-neutral-900">
              {returnTarget?.companyName}
            </span>
            ?
          </p>
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            This cancels the invoice and adds{' '}
            <span className="font-medium">
              {formatNumber(
                returnTarget?.items.reduce(
                  (sum, item) => sum + item.quantity,
                  0,
                ) ?? 0,
              )}{' '}
              units
            </span>{' '}
            back into inventory across {returnTarget?.items.length ?? 0}{' '}
            {returnTarget?.items.length === 1 ? 'line item' : 'line items'}. This
            action cannot be repeated.
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="return-reason"
              className="block text-xs font-medium text-neutral-700"
            >
              Return Reason{' '}
              <span className="font-normal text-neutral-400">(optional)</span>
            </label>
            <textarea
              id="return-reason"
              rows={2}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Customer returned goods, damaged batch..."
              className="w-full resize-y rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setReturnTarget(null)}
              className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={returning}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
            >
              {returning ? 'Returning...' : 'Return & Restock'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  )
}

