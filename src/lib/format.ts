const moneyFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const intFormatter = new Intl.NumberFormat('en-US')

export function formatMoney(amount: number): string {
  return `Rs. ${moneyFormatter.format(amount)}`
}

export function formatAmount(amount: number): string {
  return moneyFormatter.format(amount)
}

export function formatNumber(value: number): string {
  return intFormatter.format(value)
}

export function formatDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

