import { InventoryView } from '../components/InventoryView'
import type { InventoryItem } from '../types/api'

interface InventoryPageProps {
  items: InventoryItem[]
  loading: boolean
  onRefresh: () => Promise<void>
}

export function InventoryPage({
  items,
  loading,
  onRefresh,
}: InventoryPageProps) {
  return <InventoryView items={items} loading={loading} onRefresh={onRefresh} />
}

