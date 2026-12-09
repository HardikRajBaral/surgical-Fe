import { useMemo, useState, type FormEvent } from 'react'
import { invoiceApi } from '../lib/api'
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  round2,
} from '../lib/format'
import type { CreateInvoiceInput, InventoryItem, Invoice } from '../types/api'
import { ErrorBanner } from './ErrorBanner'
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

function suggestInvoiceNumber(existingCount: number): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const seq = String(existingCount + 1).padStart(3, '0')
  return `INV-${y}${m}${d}-${seq}`
}

export function InvoicesView({
  invoices,
  inventory,
  loading,
  onRefresh,
}: InvoicesViewProps) {
  const [search, setSearch] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [vatNumber, setVatNumber] = useState('')
  const [vatRate, setVatRate] = useState('13')
  const [pickerSearch, setPickerSearch] = useState('')
  const [pickerInventoryId, setPickerInventoryId] = useState('')
  const [pickerQuantity, setPickerQuantity] = useState('1')
  const [draftItems, setDraftItems] = useState<DraftLineItem[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<unknown>(null)

  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<unknown>(null)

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

  const filteredInvoices = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return invoices
    return invoices.filter(
      (inv) =>
        inv.invoiceNumber.toLowerCase().includes(query) ||
        inv.companyName.toLowerCase().includes(query) ||
        inv.customerName.toLowerCase().includes(query) ||
        (inv.vatNumber ?? '').toLowerCase().includes(query),
    )
  }, [invoices, search])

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
    setInvoiceNumber(suggestInvoiceNumber(invoices.length))
    setCompanyName('')
    setCustomerName('')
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

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleteError(null)
    setDeleting(true)
    try {
      await invoiceApi.remove(deleteTarget.id)
      if (selectedInvoice?.id === deleteTarget.id) {
        setSelectedInvoice(null)
      }
      setDeleteTarget(null)
      await onRefresh()
    } catch (err) {
      setDeleteError(err)
    } finally {
      setDeleting(false)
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

      <div className="rounded-xl border border-neutral-200 bg-white p-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by invoice number, company, buyer, or VAT number..."
          className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:bg-white focus:outline-none"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        {loading && invoices.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-neutral-500">
            Loading invoices...
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-neutral-900">
              {invoices.length === 0
                ? 'No invoices created yet'
                : 'No matching invoices'}
            </p>
            <p className="text-xs text-neutral-500">
              {invoices.length === 0
                ? inStockItems.length === 0
                  ? 'Add inventory items with stock > 0 to create your first invoice.'
                  : 'Create an invoice to bill a customer and update stock levels.'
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
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filteredInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-neutral-50/80 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-medium text-neutral-900 whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-neutral-900">
                        {inv.companyName}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {inv.customerName}
                        {inv.vatNumber ? ` · VAT ${inv.vatNumber}` : ''}
                      </div>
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
                      {formatDate(inv.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setSelectedInvoice(inv)}
                        className="rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null)
                          setDeleteTarget(inv)
                        }}
                        className="rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 hover:border-rose-200 cursor-pointer"
                      >
                        Delete
                      </button>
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
                placeholder="INV-2026-001"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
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
            ? `Invoice ${selectedInvoice.invoiceNumber}`
            : 'Invoice'
        }
        onClose={() => setSelectedInvoice(null)}
        size="xl"
        printable
      >
        {selectedInvoice && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:justify-between border-b border-neutral-200 pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  From
                </p>
                <h3 className="mt-1 text-base font-semibold text-neutral-900">
                  {selectedInvoice.sellerName}
                </h3>
                <p className="text-sm text-neutral-600">
                  {selectedInvoice.sellerAddress}
                </p>
                {selectedInvoice.sellerVat && (
                  <p className="text-xs text-neutral-500 mt-1">
                    VAT: <span className="font-mono">{selectedInvoice.sellerVat}</span>
                  </p>
                )}
                {selectedInvoice.sellerPhone && (
                  <p className="text-xs text-neutral-500">
                    Phone: {selectedInvoice.sellerPhone}
                  </p>
                )}
              </div>

              <div className="sm:text-right">
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  Invoice
                </p>
                <p className="mt-1 font-mono text-base font-semibold text-neutral-900">
                  {selectedInvoice.invoiceNumber}
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Issued {formatDateTime(selectedInvoice.createdAt)}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Bill To
              </p>
              <p className="mt-1 text-sm font-semibold text-neutral-900">
                {selectedInvoice.companyName}
              </p>
              <p className="text-sm text-neutral-600">
                Attn: {selectedInvoice.customerName}
              </p>
              {selectedInvoice.vatNumber && (
                <p className="text-xs text-neutral-500 mt-0.5">
                  VAT: <span className="font-mono">{selectedInvoice.vatNumber}</span>
                </p>
              )}
            </div>

            <div className="overflow-hidden rounded-lg border border-neutral-200">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium uppercase tracking-wider text-neutral-500">
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-4 py-2.5 text-right">Unit Price</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {selectedInvoice.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2.5 font-medium text-neutral-900">
                        {item.productName}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-neutral-700">
                        {formatMoney(item.unitPrice)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-neutral-700">
                        {formatNumber(item.quantity)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium text-neutral-900">
                        {formatMoney(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <div className="w-full max-w-xs space-y-1.5 text-sm">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(selectedInvoice.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>VAT ({selectedInvoice.vatRate}%)</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(selectedInvoice.vatAmount)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-neutral-200 pt-2 text-base font-semibold text-neutral-900">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(selectedInvoice.totalAmount)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-200 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Print Invoice
              </button>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Invoice Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Delete Invoice"
        onClose={() => setDeleteTarget(null)}
        size="md"
      >
        <div className="space-y-4">
          <ErrorBanner
            error={deleteError}
            onDismiss={() => setDeleteError(null)}
          />
          <p className="text-sm text-neutral-600">
            Delete invoice{' '}
            <span className="font-mono font-medium text-neutral-900">
              {deleteTarget?.invoiceNumber}
            </span>{' '}
            for{' '}
            <span className="font-medium text-neutral-900">
              {deleteTarget?.companyName}
            </span>
            ? Note that deleting an invoice does not automatically restore
            deducted inventory stock.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              {deleting ? 'Deleting...' : 'Delete Invoice'}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  )
}

