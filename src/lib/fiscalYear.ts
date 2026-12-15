import NepaliDate from 'nepali-date-converter'

export interface NepaliFiscalYear {
  /** The Bikram Sambat year the fiscal year starts in. */
  startYear: number
  /** Fiscal year label such as 2083/84. */
  label: string
  /** Prefix used by invoice numbers, including the trailing dash. */
  prefix: string
}

/**
 * Nepal's fiscal year starts on Shrawan 1 (around mid-July). NepaliDate months
 * are zero-based, so Shrawan is month index 3.
 */
export function getCurrentNepaliFiscalYear(
  date: Date = new Date(),
): NepaliFiscalYear {
  const nepaliDate = new NepaliDate(date)
  const bsYear = nepaliDate.getYear()
  const bsMonth = nepaliDate.getMonth()
  const startYear = bsMonth >= 3 ? bsYear : bsYear - 1
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0')
  const label = `${startYear}/${endYearShort}`

  return { startYear, label, prefix: `${label}-` }
}
