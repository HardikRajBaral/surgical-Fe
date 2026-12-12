import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { ErrorBanner } from './ErrorBanner'
import { healthApi, inventoryApi, invoiceApi } from '../lib/api'
import { HomePage } from '../pages/HomePage'
import { InventoryPage } from '../pages/InventoryPage'
import { InvoicesPage } from '../pages/InvoicesPage'
import type {
  CountryAnalytics,
  HealthResponse,
  InventoryItem,
  Invoice,
} from '../types/api'

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return `rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-white text-neutral-900 shadow-xs'
      : 'text-neutral-600 hover:text-neutral-900'
  }`
}

export function DashboardLayout() {
  const { user, logout } = useAuth()
  const [inventory, setInventory] = useState<InventoryItem[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [countryAnalytics, setCountryAnalytics] = useState<CountryAnalytics[]>(
    [],
  )
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)

  const fetchDashboardData = useCallback(async () => {
    const [healthRes, inventoryRes, invoicesRes, analyticsRes] =
      await Promise.all([
        healthApi.check().catch(() => null),
        inventoryApi.list(),
        invoiceApi.list(),
        inventoryApi.countryAnalytics().catch(() => []),
      ])
    return { healthRes, inventoryRes, invoicesRes, analyticsRes }
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { healthRes, inventoryRes, invoicesRes, analyticsRes } =
        await fetchDashboardData()
      setHealth(healthRes)
      setInventory(inventoryRes)
      setInvoices(invoicesRes)
      setCountryAnalytics(analyticsRes)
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
      .then(({ healthRes, inventoryRes, invoicesRes, analyticsRes }) => {
        if (!active) return
        setHealth(healthRes)
        setInventory(inventoryRes)
        setInvoices(invoicesRes)
        setCountryAnalytics(analyticsRes)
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

  // The dedicated /health probe can be blocked by browser extensions/ad
  // blockers, so fall back to "the data requests succeeded" for the indicator.
  const apiReachable = !loading && !error
  const isHealthy = health?.status === 'ok' || (health === null && apiReachable)

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white no-print">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <Link to="/" className="group">
              <h1 className="text-base font-semibold tracking-tight text-neutral-900 group-hover:text-neutral-700">
                Surgical ERP
              </h1>
              <p className="text-xs text-neutral-500">
                Inventory &amp; VAT Invoicing
              </p>
            </Link>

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
              <NavLink to="/" end className={navLinkClass}>
                Home
              </NavLink>
              <NavLink to="/inventory" className={navLinkClass}>
                Inventory
                <span className="ml-1.5 font-mono text-xs text-neutral-400">
                  {inventory.length}
                </span>
              </NavLink>
              <NavLink to="/invoices" className={navLinkClass}>
                Invoices
                <span className="ml-1.5 font-mono text-xs text-neutral-400">
                  {invoices.length}
                </span>
              </NavLink>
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
                  ? health
                    ? `API OK · ${health.checks.database.latencyMs}ms`
                    : 'API OK'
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

            <div className="flex items-center gap-2 border-l border-neutral-200 pl-3">
              <span className="hidden text-xs text-neutral-500 sm:inline">
                Signed in as{' '}
                <span className="font-medium text-neutral-800">
                  {user?.username}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void logout()}
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {Boolean(error) && (
          <div className="space-y-2 no-print">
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

        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                inventory={inventory}
                invoices={invoices}
                countryAnalytics={countryAnalytics}
                loading={loading}
              />
            }
          />
          <Route
            path="/inventory"
            element={
              <InventoryPage
                items={inventory}
                loading={loading}
                onRefresh={loadAll}
              />
            }
          />
          <Route
            path="/invoices"
            element={
              <InvoicesPage
                invoices={invoices}
                inventory={inventory}
                loading={loading}
                onRefresh={loadAll}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
