import { useMemo, useState } from 'react'
import { formatMoney, formatNumber } from '../lib/format'
import type { CountryAnalytics } from '../types/api'

interface CountryAnalysisProps {
  analytics: CountryAnalytics[]
  loading: boolean
}

type ShareMetric = 'stockValue' | 'salesRevenue'

export function CountryAnalysis({ analytics, loading }: CountryAnalysisProps) {
  const [metric, setMetric] = useState<ShareMetric>('stockValue')

  const { rows, totalMetricValue } = useMemo(() => {
    const sorted = [...analytics].sort((a, b) =>
      metric === 'stockValue'
        ? b.stockValue - a.stockValue || b.skuCount - a.skuCount
        : b.salesRevenue - a.salesRevenue || b.unitsSold - a.unitsSold,
    )
    const total = sorted.reduce(
      (sum, row) =>
        sum + (metric === 'stockValue' ? row.stockValue : row.salesRevenue),
      0,
    )
    return { rows: sorted, totalMetricValue: total }
  }, [analytics, metric])

  return (
    <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-neutral-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900">
            Import Country Analysis
          </h3>
          <p className="text-xs text-neutral-500">
            Stock valuation, SKU availability, and billed sales grouped by
            country of origin.
          </p>
        </div>

        <div className="inline-flex self-start rounded-lg border border-neutral-200 bg-neutral-50 p-0.5">
          <button
            type="button"
            onClick={() => setMetric('stockValue')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              metric === 'stockValue'
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            By Stock Value
          </button>
          <button
            type="button"
            onClick={() => setMetric('salesRevenue')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              metric === 'salesRevenue'
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            By Sales Revenue
          </button>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-neutral-500">
          Loading country analysis...
        </div>
      ) : rows.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-neutral-500">
          Add products with an import country to see country-level analysis.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/70 text-xs font-medium uppercase tracking-wider text-neutral-500">
                <th className="px-4 py-3">Country</th>
                <th className="px-4 py-3 text-right">SKUs</th>
                <th className="px-4 py-3 text-right">Stock Units</th>
                <th className="px-4 py-3 text-right">Stock Value</th>
                <th className="px-4 py-3 text-right">Units Sold</th>
                <th className="px-4 py-3 text-right">Sales Revenue</th>
                <th className="px-4 py-3 w-44">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {rows.map((row) => {
                const value =
                  metric === 'stockValue' ? row.stockValue : row.salesRevenue
                const sharePct =
                  totalMetricValue > 0 ? (value / totalMetricValue) * 100 : 0

                return (
                  <tr
                    key={row.country}
                    className="hover:bg-neutral-50/80 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-neutral-900">
                        {row.country}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {row.availableCount} available
                        {row.outOfStockCount > 0
                          ? ` · ${row.outOfStockCount} out`
                          : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-800 whitespace-nowrap">
                      {formatNumber(row.skuCount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-800 whitespace-nowrap">
                      {formatNumber(row.totalUnits)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-900 whitespace-nowrap">
                      {formatMoney(row.stockValue)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                      {formatNumber(row.unitsSold)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-neutral-900 whitespace-nowrap">
                      {formatMoney(row.salesRevenue)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
                          <div
                            className="h-full rounded-full bg-neutral-900 transition-all"
                            style={{
                              width: `${Math.max(sharePct > 0 ? 4 : 0, Math.min(100, sharePct))}%`,
                            }}
                          />
                        </div>
                        <span className="w-11 text-right font-mono tabular-nums text-xs text-neutral-500">
                          {sharePct.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

