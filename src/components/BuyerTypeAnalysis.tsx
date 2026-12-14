import { useMemo } from 'react'
import { formatMoney, formatNumber } from '../lib/format'
import type { Invoice } from '../types/api'

interface BuyerTypeAnalysisProps {
  invoices: Invoice[]
  loading: boolean
}

interface BuyerTypeRow {
  type: string
  invoiceCount: number
  unitsSold: number
  revenue: number
}

export function BuyerTypeAnalysis({
  invoices,
  loading,
}: BuyerTypeAnalysisProps) {
  const { revenueRows, itemsSoldRows, totalRevenue, totalUnits } =
    useMemo(() => {
      const grouped = new Map<string, BuyerTypeRow>()

      for (const invoice of invoices) {
        const type = invoice.customerType?.trim() || 'Unspecified'
        const current = grouped.get(type) ?? {
          type,
          invoiceCount: 0,
          unitsSold: 0,
          revenue: 0,
        }
        current.invoiceCount += 1
        current.revenue += invoice.totalAmount
        current.unitsSold += invoice.items.reduce(
          (sum, item) => sum + item.quantity,
          0,
        )
        grouped.set(type, current)
      }

      const allRows = [...grouped.values()]

      return {
        revenueRows: [...allRows].sort(
          (a, b) => b.revenue - a.revenue || b.unitsSold - a.unitsSold,
        ),
        itemsSoldRows: [...allRows].sort(
          (a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue,
        ),
        totalRevenue: allRows.reduce((sum, row) => sum + row.revenue, 0),
        totalUnits: allRows.reduce((sum, row) => sum + row.unitsSold, 0),
      }
    }, [invoices])

  if (loading && invoices.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white px-4 py-8 text-center text-xs text-neutral-500">
        Loading buyer type analysis...
      </div>
    )
  }

  if (revenueRows.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white px-4 py-8 text-center text-xs text-neutral-500">
        Create an invoice with a buyer type to see this analysis.
      </div>
    )
  }

  return (
    <>
      {/* Revenue by buyer type */}
      <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
        <div className="border-b border-neutral-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-neutral-900">
            Revenue by Buyer Type
          </h3>
          <p className="text-xs text-neutral-500">
            {formatMoney(totalRevenue)} total revenue split across buyer
            categories.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-px bg-neutral-200 sm:grid-cols-2 lg:grid-cols-4">
          {revenueRows.map((row) => {
            const sharePct =
              totalRevenue > 0 ? (row.revenue / totalRevenue) * 100 : 0

            return (
              <div key={row.type} className="bg-white p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    {row.type}
                  </p>
                  <span className="font-mono tabular-nums text-xs text-neutral-400">
                    {sharePct.toFixed(0)}%
                  </span>
                </div>
                <p className="mt-1.5 font-mono tabular-nums text-lg font-semibold text-neutral-900">
                  {formatMoney(row.revenue)}
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">
                  {formatNumber(row.invoiceCount)}{' '}
                  {row.invoiceCount === 1 ? 'invoice' : 'invoices'} ·{' '}
                  {formatNumber(row.unitsSold)} items sold
                </p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-neutral-100">
                  <div
                    className="h-full rounded-full bg-neutral-900"
                    style={{
                      width: `${Math.max(
                        sharePct > 0 ? 4 : 0,
                        Math.min(100, sharePct),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Items sold by buyer type */}
      <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
        <div className="border-b border-neutral-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-neutral-900">
            Items Sold by Buyer Type
          </h3>
          <p className="text-xs text-neutral-500">
            {formatNumber(totalUnits)} items sold across buyer categories.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-px bg-neutral-200 sm:grid-cols-2 lg:grid-cols-4">
          {itemsSoldRows.map((row) => {
            const sharePct =
              totalUnits > 0 ? (row.unitsSold / totalUnits) * 100 : 0

            return (
              <div key={row.type} className="bg-white p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    {row.type}
                  </p>
                  <span className="font-mono tabular-nums text-xs text-neutral-400">
                    {sharePct.toFixed(0)}%
                  </span>
                </div>
                <p className="mt-1.5 font-mono tabular-nums text-lg font-semibold text-neutral-900">
                  {formatNumber(row.unitsSold)}{' '}
                  <span className="text-sm font-medium text-neutral-500">
                    items
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">
                  {formatNumber(row.invoiceCount)}{' '}
                  {row.invoiceCount === 1 ? 'invoice' : 'invoices'} ·{' '}
                  {formatMoney(row.revenue)} revenue
                </p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-neutral-100">
                  <div
                    className="h-full rounded-full bg-emerald-600"
                    style={{
                      width: `${Math.max(
                        sharePct > 0 ? 4 : 0,
                        Math.min(100, sharePct),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
