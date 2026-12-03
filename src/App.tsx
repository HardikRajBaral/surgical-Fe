import { useCallback, useEffect, useState } from 'react'
import { ErrorBanner } from './components/ErrorBanner'
import { InventoryView } from './components/InventoryView'
import { InvoicesView } from './components/InvoicesView'
import { OverviewCards } from './components/OverviewCards'
import { healthApi, inventoryApi, invoiceApi } from './lib/api'
import type { HealthResponse, InventoryItem, Invoice } from './types/api'

type ActiveTab = 'inventory' | 'invoices'

function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('inventory')
  const [inventory, setInventory] = useState<InventoryItem[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)

  const fetchDashboardData = useCallback(async () => {
    const [healthRes, inventoryRes, invoicesRes] = await Promise.all([
      healthApi.check().catch(() => null),
      inventoryApi.list(),
      invoiceApi.list(),
    ])
    return { healthRes, inventoryRes, invoicesRes }
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { healthRes, inventoryRes, invoicesRes } =
        await fetchDashboardData()
      setHealth(healthRes)
      setInventory(inventoryRes)
      setInvoices(invoicesRes)
    } catch (err) {
      setHealth(null)
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [fetchDashboardData])

  useEffect(() => {
    let active = true
    fetchDashboardData()
      .then(({ healthRes, inventoryRes, invoicesRes }) => {
        if (!active) return
        setHealth(healthRes)
        setInventory(inventoryRes)
        setInvoices(invoicesRes)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setHealth(null)
        setError(err)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [fetchDashboardData])

  const isHealthy = health?.status === 'ok'

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white no-print">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-base font-semibold tracking-tight text-neutral-900">
                Surgical ERP
              </h1>
              <p className="text-xs text-neutral-500">
                Inventory &amp; VAT Invoicing
              </p>
            </div>

            <div className="flex items-center gap-2 sm:hidden">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  isHealthy
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-neutral-200 bg-neutral-100 text-neutral-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isHealthy ? 'bg-emerald-600' : 'bg-neutral-400'
                  }`}
                />
                {isHealthy ? 'API Online' : 'Offline'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <nav
              aria-label="Primary"
              className="inline-flex rounded-lg border border-neutral-200 bg-neutral-50 p-0.5"
            >
              <button
                type="button"
                onClick={() => setActiveTab('inventory')}
                className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  activeTab === 'inventory'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Inventory
                <span className="ml-1.5 font-mono text-xs text-neutral-400">
                  {inventory.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('invoices')}
                className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  activeTab === 'invoices'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Invoices
                <span className="ml-1.5 font-mono text-xs text-neutral-400">
                  {invoices.length}
                </span>
              </button>
            </nav>

            <div className="hidden sm:flex items-center gap-2">
              <span
                title={
                  health
                    ? `Database ${health.checks.database.status} (${health.checks.database.latencyMs} ms)`
                    : 'Backend unreachable'
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                  isHealthy
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-neutral-200 bg-neutral-100 text-neutral-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isHealthy ? 'bg-emerald-600' : 'bg-neutral-400'
                  }`}
                />
                {isHealthy
                  ? `API OK · ${health.checks.database.latencyMs}ms`
                  : 'API Offline'}
              </span>

              <button
                type="button"
                onClick={() => void loadAll()}
                disabled={loading}
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Syncing...' : 'Refresh'}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="no-print space-y-6">
          {Boolean(error) && (
            <div className="space-y-2">
              <ErrorBanner error={error} onDismiss={() => setError(null)} />
              <div>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 cursor-pointer"
                >
                  Retry Connection
                </button>
              </div>
            </div>
          )}

          <OverviewCards inventory={inventory} invoices={invoices} />
        </div>

        <div className="print:block">
          {activeTab === 'inventory' ? (
            <InventoryView
              items={inventory}
              loading={loading}
              onRefresh={loadAll}
            />
          ) : (
            <InvoicesView
              invoices={invoices}
              inventory={inventory}
              loading={loading}
              onRefresh={loadAll}
            />
          )}
        </div>
      </main>
    </div>
  )
}

export default App
