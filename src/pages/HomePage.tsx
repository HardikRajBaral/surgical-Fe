import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { BuyerTypeAnalysis } from '../components/BuyerTypeAnalysis'
import { CountryAnalysis } from '../components/CountryAnalysis'
import { OverviewCards } from '../components/OverviewCards'
import { StatusBadge } from '../components/StatusBadge'
import { formatDate, formatMoney, formatNumber } from '../lib/format'
import type { CountryAnalytics, InventoryItem, Invoice } from '../types/api'

interface HomePageProps {
  inventory: InventoryItem[]
  invoices: Invoice[]
  countryAnalytics: CountryAnalytics[]
  loading: boolean
}

export function HomePage({
  inventory,
  invoices,
  countryAnalytics,
  loading,
}: HomePageProps) {
  const lowOrOutOfStock = useMemo(
    () =>
      inventory
        .filter((item) => item.status === 'OUT_OF_STOCK' || item.quantity <= 5)
        .slice(0, 5),
    [inventory],
  )

  const recentInvoices = useMemo(() => invoices.slice(0, 5), [invoices])

  // Returned invoices stay visible for audit, but must not count as revenue.
  const billableInvoices = useMemo(
    () => invoices.filter((invoice) => !invoice.returnedAt),
    [invoices],
  )

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-neutral-900">
            Overview
          </h2>
          <p className="text-sm text-neutral-500">
            Summary of inventory stock, import countries, valuation, and billing
            activity.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/inventory"
            className="rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            Inventory
          </Link>
          <Link
            to="/invoices"
            className="rounded-lg bg-neutral-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-neutral-800 transition-colors"
          >
            Invoices
          </Link>
        </div>
      </div>

      <OverviewCards inventory={inventory} invoices={billableInvoices} />

      <BuyerTypeAnalysis invoices={billableInvoices} loading={loading} />

      <CountryAnalysis analytics={countryAnalytics} loading={loading} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
            <h3 className="text-sm font-semibold text-neutral-900">
              Stock Attention
            </h3>
            <Link
              to="/inventory"
              className="text-xs font-medium text-neutral-600 hover:text-neutral-900"
            >
              View all →
            </Link>
          </div>

          {loading && inventory.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-neutral-500">
              Loading inventory...
            </div>
          ) : lowOrOutOfStock.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-neutral-500">
              {inventory.length === 0
                ? 'No inventory items added yet.'
                : 'All products are well stocked.'}
            </div>
          ) : (
            <ul className="divide-y divide-neutral-200">
              {lowOrOutOfStock.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-neutral-900">
                      {item.productName}
                    </p>
                    <p className="font-mono text-xs text-neutral-500">
                      {item.code} · {item.country} ·{' '}
                      {formatNumber(item.quantity)} left
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
            <h3 className="text-sm font-semibold text-neutral-900">
              Recent Invoices
            </h3>
            <Link
              to="/invoices"
              className="text-xs font-medium text-neutral-600 hover:text-neutral-900"
            >
              View all →
            </Link>
          </div>

          {loading && invoices.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-neutral-500">
              Loading invoices...
            </div>
          ) : recentInvoices.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-neutral-500">
              No invoices issued yet.
            </div>
          ) : (
            <ul className="divide-y divide-neutral-200">
              {recentInvoices.map((inv) => (
                <li
                  key={inv.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-neutral-900">
                      {inv.companyName}
                    </p>
                    <p className="text-xs text-neutral-500">
                      <span className="font-mono">{inv.invoiceNumber}</span> ·{' '}
                      {formatDate(inv.createdAt)}
                      {inv.returnedAt ? (
                        <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                          Returned
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono tabular-nums font-medium text-neutral-900">
                    {formatMoney(inv.totalAmount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
