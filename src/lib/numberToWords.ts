const ONES = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
] as const

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
] as const

function underHundred(value: number): string {
  if (value < 20) return ONES[value]
  const tens = TENS[Math.floor(value / 10)]
  const ones = value % 10
  return ones === 0 ? tens : `${tens} ${ONES[ones]}`
}

function underThousand(value: number): string {
  if (value < 100) return underHundred(value)
  const hundreds = Math.floor(value / 100)
  const remainder = value % 100
  const prefix = `${ONES[hundreds]} Hundred`
  return remainder === 0 ? prefix : `${prefix} ${underHundred(remainder)}`
}

/**
 * Converts a non-negative integer to words using the Indian/Nepali numbering
 * system (thousand, lakh, crore), e.g. 1_25_000 -> "One Lakh Twenty Five Thousand".
 */
export function numberToWords(value: number): string {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('numberToWords expects a finite, non-negative number')
  }

  let remaining = Math.floor(value)
  if (remaining === 0) return 'Zero'

  const parts: string[] = []

  const crore = Math.floor(remaining / 1_00_00_000)
  if (crore > 0) {
    parts.push(`${numberToWords(crore)} Crore`)
    remaining %= 1_00_00_000
  }

  const lakh = Math.floor(remaining / 1_00_000)
  if (lakh > 0) {
    parts.push(`${underThousand(lakh)} Lakh`)
    remaining %= 1_00_000
  }

  const thousand = Math.floor(remaining / 1_000)
  if (thousand > 0) {
    parts.push(`${underThousand(thousand)} Thousand`)
    remaining %= 1_000
  }

  if (remaining > 0) {
    parts.push(underThousand(remaining))
  }

  return parts.join(' ')
}

/**
 * Formats an amount as words without a currency prefix/suffix.
 * Example: 351555.44 -> "Three Lakh Fifty One Thousand Five Hundred Fifty Five
 * and Forty Four Paise Only/-"; 11187 -> "Eleven Thousand One Hundred Eighty
 * Seven Only/-".
 */
export function amountInWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error('amountInWords expects a finite, non-negative amount')
  }

  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100
  const rupees = Math.floor(rounded)
  const paise = Math.round((rounded - rupees) * 100)

  const rupeesPart = numberToWords(rupees)
  const paisePart =
    paise > 0 ? ` and ${numberToWords(paise)} Paise` : ''

  return `${rupeesPart}${paisePart} Only/-`
}
