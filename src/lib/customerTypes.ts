export const CUSTOMER_TYPES = [
  'Retailer',
  'Dealer',
  'Wholesaler',
  'Distributor',
  'Hospital',
  'Clinic',
  'Pharmacy',
  'Other',
] as const

export type CustomerType = (typeof CUSTOMER_TYPES)[number]
