import { useMemo, useState, type FormEvent } from 'react'
import { inventoryApi } from '../lib/api'
import { formatDate, formatMoney, formatNumber } from '../lib/format'
import type {
  CreateInventoryInput,
  InventoryItem,
  InventoryStatus,
} from '../types/api'
import { ErrorBanner } from './ErrorBanner'
import { Modal } from './Modal'
import { StatusBadge } from './StatusBadge'

interface InventoryViewProps {
  items: InventoryItem[]
  loading: boolean
  onRefresh: () => Promise<void>
}

interface InventoryFormState {
  code: string
  productName: string
  country: string
  quantity: string
  price: string
  status: InventoryStatus
}

const EMPTY_FORM: InventoryFormState = {
  code: '',
  productName: '',
  country: '',
  quantity: '0',
  price: '0',
  status: 'AVAILABLE',
}

const SUGGESTED_COUNTRIES = [
  'India',
  'China',
  'South Korea',
  'Malaysia',
  'Singapore',
]

const OTHER_COUNTRY_VALUE = '__OTHER__'

export function InventoryView({
  items,
  loading,
  onRefresh,
}: InventoryViewProps) {
  const [search, setSearch] = useState('')
  const [countryFilter, setCountryFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | InventoryStatus>(
    'ALL',
  )

  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)
  const [form, setForm] = useState<InventoryFormState>(EMPTY_FORM)
  const [useCustomCountry, setUseCustomCountry] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<unknown>(null)

  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<unknown>(null)

  const countries = useMemo(() => {
    const set = new Set<string>()
    for (const item of items) {
      if (item.country) set.add(item.country)
    }
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [items])

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false
      if (countryFilter !== 'ALL' && item.country !== countryFilter)
        return false
      if (!query) return true
      return (
        item.productName.toLowerCase().includes(query) ||
        item.code.toLowerCase().includes(query) ||
        (item.country ?? '').toLowerCase().includes(query)
      )
    })
  }, [items, search, statusFilter, countryFilter])

  const hasActiveFilters =
    search.trim() !== '' ||
    countryFilter !== 'ALL' ||
    statusFilter !== 'ALL'

  function resetFilters() {
    setSearch('')
    setCountryFilter('ALL')
    setStatusFilter('ALL')
  }

  function openCreateModal() {
    setEditingItem(null)
    setForm(EMPTY_FORM)
    setUseCustomCountry(false)
    setFormError(null)
    setFormModalOpen(true)
  }

  function openEditModal(item: InventoryItem) {
    const existingCountry = item.country ?? ''
    const isPreset = SUGGESTED_COUNTRIES.includes(existingCountry)
    setEditingItem(item)
    setForm({
      code: item.code,
      productName: item.productName,
      country: existingCountry,
      quantity: String(item.quantity),
      price: String(item.price),
      status: item.status,
    })
    setUseCustomCountry(existingCountry !== '' && !isPreset)
    setFormError(null)
    setFormModalOpen(true)
  }

  function handleQuantityChange(nextQuantity: string) {
    const parsed = Number(nextQuantity)
    setForm((prev) => ({
      ...prev,
      quantity: nextQuantity,
      status:
        nextQuantity !== '' && Number.isFinite(parsed) && parsed <= 0
          ? 'OUT_OF_STOCK'
          : nextQuantity !== '' && Number.isFinite(parsed) && parsed > 0
            ? 'AVAILABLE'
            : prev.status,
    }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)

    const trimmedCode = form.code.trim().toUpperCase()
    const trimmedName = form.productName.trim()
    const trimmedCountry = form.country.trim()
    const quantityNum = Number(form.quantity)
    const priceNum = Number(form.price)

    if (!trimmedCode || !trimmedName || !trimmedCountry) {
      setFormError(
        new Error(
          'Product code, product name, and import country are required.',
        ),
      )
      return
    }
    if (!Number.isInteger(quantityNum) || quantityNum < 0) {
      setFormError(new Error('Quantity must be a whole number (0 or greater).'))
      return
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setFormError(new Error('Price must be 0 or greater.'))
      return
    }

    const payload: CreateInventoryInput = {
      code: trimmedCode,
      productName: trimmedName,
      country: trimmedCountry,
      quantity: quantityNum,
      price: priceNum,
      status: form.status,
    }

    setSubmitting(true)
    try {
      if (editingItem) {
        await inventoryApi.update(editingItem.id, payload)
      } else {
        await inventoryApi.create(payload)
      }
      setFormModalOpen(false)
      await onRefresh()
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
      await inventoryApi.remove(deleteTarget.id)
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
            Inventory
          </h2>
          <p className="text-sm text-neutral-500">
            Manage surgical supplies, unit prices, and available stock.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 transition-colors cursor-pointer"
        >
          + Add Item
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-neutral-200 bg-white p-3">
          <div className="relative flex-1">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name, code, or country..."
              aria-label="Search inventory products"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 pr-8 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:bg-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1 text-xs text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by import country"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 focus:border-neutral-400 focus:outline-none"
            >
              <option value="ALL">All Countries</option>
              {countries.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              {(['ALL', 'AVAILABLE', 'OUT_OF_STOCK'] as const).map((status) => {
                const active = statusFilter === status
                const label =
                  status === 'ALL'
                    ? 'All'
                    : status === 'AVAILABLE'
                      ? 'Available'
                      : 'Out of stock'
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-neutral-900 text-white'
                        : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between px-1 text-xs text-neutral-500">
            <span>
              Showing{' '}
              <span className="font-mono font-medium text-neutral-800">
                {formatNumber(filteredItems.length)}
              </span>{' '}
              of{' '}
              <span className="font-mono font-medium text-neutral-800">
                {formatNumber(items.length)}
              </span>{' '}
              products
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-medium text-neutral-700 hover:text-neutral-900 underline underline-offset-2 cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        {loading && items.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-neutral-500">
            Loading inventory...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-neutral-900">
              {items.length === 0
                ? 'No inventory items yet'
                : 'No matching items'}
            </p>
            <p className="text-xs text-neutral-500">
              {items.length === 0
                ? 'Add your first surgical product to start tracking stock and billing.'
                : 'Try adjusting your search query or filters.'}
            </p>
            {items.length > 0 && hasActiveFilters && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/70 text-xs font-medium uppercase tracking-wider text-neutral-500">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Imported From</th>
                  <th className="px-4 py-3 text-right">Unit Price</th>
                  <th className="px-4 py-3 text-right">Quantity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-neutral-50/80 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-medium text-neutral-700 whitespace-nowrap">
                      {item.code}
                    </td>
                    <td className="px-4 py-3 font-medium text-neutral-900">
                      {item.productName}
                    </td>
                    <td className="px-4 py-3 text-neutral-700 whitespace-nowrap">
                      {item.country}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-800 whitespace-nowrap">
                      {formatMoney(item.price)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-800 whitespace-nowrap">
                      {formatNumber(item.quantity)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-500 whitespace-nowrap">
                      {formatDate(item.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null)
                          setDeleteTarget(item)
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

      {/* Add / Edit Inventory Modal */}
      <Modal
        open={formModalOpen}
        title={editingItem ? 'Edit Inventory Item' : 'Add Inventory Item'}
        subtitle={
          editingItem
            ? `Updating ${editingItem.code}`
            : 'Product codes are stored in uppercase and must be unique.'
        }
        onClose={() => setFormModalOpen(false)}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner error={formError} onDismiss={() => setFormError(null)} />

          <div className="space-y-1.5">
            <label
              htmlFor="inv-code"
              className="block text-xs font-medium text-neutral-700"
            >
              Product Code
            </label>
            <input
              id="inv-code"
              type="text"
              required
              value={form.code}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  code: e.target.value.toUpperCase(),
                }))
              }
              placeholder="e.g. SCL-01"
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="inv-name"
              className="block text-xs font-medium text-neutral-700"
            >
              Product Name
            </label>
            <input
              id="inv-name"
              type="text"
              required
              value={form.productName}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, productName: e.target.value }))
              }
              placeholder="e.g. Surgical Scalpel No. 10"
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="inv-country"
              className="block text-xs font-medium text-neutral-700"
            >
              Imported From (Country)
            </label>
            <select
              id="inv-country"
              required={!useCustomCountry}
              value={
                useCustomCountry
                  ? OTHER_COUNTRY_VALUE
                  : SUGGESTED_COUNTRIES.includes(form.country)
                    ? form.country
                    : ''
              }
              onChange={(e) => {
                const value = e.target.value
                if (value === OTHER_COUNTRY_VALUE) {
                  setUseCustomCountry(true)
                  setForm((prev) => ({
                    ...prev,
                    country: SUGGESTED_COUNTRIES.includes(prev.country)
                      ? ''
                      : prev.country,
                  }))
                } else {
                  setUseCustomCountry(false)
                  setForm((prev) => ({ ...prev, country: value }))
                }
              }}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
            >
              <option value="">Select import country...</option>
              {SUGGESTED_COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
              <option value={OTHER_COUNTRY_VALUE}>Other (enter manually)</option>
            </select>

            {useCustomCountry && (
              <input
                type="text"
                required
                value={form.country}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, country: e.target.value }))
                }
                placeholder="Enter country name..."
                aria-label="Custom import country"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="inv-qty"
                className="block text-xs font-medium text-neutral-700"
              >
                Quantity
              </label>
              <input
                id="inv-qty"
                type="number"
                min={0}
                step={1}
                required
                value={form.quantity}
                onChange={(e) => handleQuantityChange(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono tabular-nums text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-price"
                className="block text-xs font-medium text-neutral-700"
              >
                Unit Price (Rs.)
              </label>
              <input
                id="inv-price"
                type="number"
                min={0}
                step="0.01"
                required
                value={form.price}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, price: e.target.value }))
                }
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono tabular-nums text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="inv-status"
              className="block text-xs font-medium text-neutral-700"
            >
              Availability Status
            </label>
            <select
              id="inv-status"
              value={form.status}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  status: e.target.value as InventoryStatus,
                }))
              }
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
            >
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="OUT_OF_STOCK">OUT_OF_STOCK</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setFormModalOpen(false)}
              className="rounded-lg border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? 'Saving...'
                : editingItem
                  ? 'Save Changes'
                  : 'Create Item'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Delete Inventory Item"
        onClose={() => setDeleteTarget(null)}
        size="md"
      >
        <div className="space-y-4">
          <ErrorBanner
            error={deleteError}
            onDismiss={() => setDeleteError(null)}
          />
          <p className="text-sm text-neutral-600">
            Are you sure you want to delete{' '}
            <span className="font-medium text-neutral-900">
              {deleteTarget?.productName}
            </span>{' '}
            (<span className="font-mono text-xs">{deleteTarget?.code}</span>)?
            This action cannot be undone.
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
              {deleting ? 'Deleting...' : 'Delete Item'}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  )
}

