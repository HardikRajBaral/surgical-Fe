import { useMemo } from 'react'
import { formatMoney, formatNumber } from '../lib/format'
import type { InventoryItem, Invoice } from '../types/api'

interface OverviewCardsProps {
  inventory: InventoryItem[]
  invoices: Invoice[]
}

export function OverviewCards({ inventory, invoices }: OverviewCardsProps) {
  const stats = useMemo(() => {
    let totalUnits = 0
    let stockValue = 0
    let outOfStockCount = 0

    for (const item of inventory) {
      totalUnits += item.quantity
      stockValue += item.price * item.quantity
      if (item.status === 'OUT_OF_STOCK' || item.quantity === 0) {
        outOfStockCount += 1
      }
    }

    let totalBilled = 0
    for (const inv of invoices) {
      totalBilled += inv.totalAmount
    }

    return {
      skuCount: inventory.length,
      availableCount: inventory.length - outOfStockCount,
      totalUnits,
      outOfStockCount,
      stockValue,
      invoiceCount: invoices.length,
      totalBilled,
    }
  }, [inventory, invoices])

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-xl border border-neutral-200 bg-white p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          Catalog SKUs
        </p>
        <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-neutral-900">
          {formatNumber(stats.skuCount)}
        </p>
        <p className="mt-1 text-xs text-neutral-500">
          {stats.availableCount} available · {stats.outOfStockCount} out of stock
        </p>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          Units in Stock
        </p>
        <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-neutral-900">
          {formatNumber(stats.totalUnits)}
        </p>
        <p className="mt-1 text-xs text-neutral-500">
          Across all inventory items
        </p>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          Stock Valuation
        </p>
        <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-neutral-900">
          {formatMoney(stats.stockValue)}
        </p>
        <p className="mt-1 text-xs text-neutral-500">
          Current on-hand value
        </p>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          Billed Revenue
        </p>
        <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-neutral-900">
          {formatMoney(stats.totalBilled)}
        </p>
        <p className="mt-1 text-xs text-neutral-500">
          From {formatNumber(stats.invoiceCount)}{' '}
          {stats.invoiceCount === 1 ? 'invoice' : 'invoices'}
        </p>
      </div>
    </div>
  )
}

