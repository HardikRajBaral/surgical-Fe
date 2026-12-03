import { InvoicesView } from '../components/InvoicesView'
import type { InventoryItem, Invoice } from '../types/api'

interface InvoicesPageProps {
  invoices: Invoice[]
  inventory: InventoryItem[]
  loading: boolean
  onRefresh: () => Promise<void>
}

export function InvoicesPage({
  invoices,
  inventory,
  loading,
  onRefresh,
}: InvoicesPageProps) {
  return (
    <InvoicesView
      invoices={invoices}
      inventory={inventory}
      loading={loading}
      onRefresh={onRefresh}
    />
  )
}

