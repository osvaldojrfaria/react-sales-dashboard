import { addDays, addMonths } from '../lib/dates'
import type { Period } from './types'

/** Date range of the (fictitious) data set: 24 months. */
export const DATA_START = '2024-12-01'
export const DATA_END = '2026-11-30'

/** First day of each preset period; every preset ends on the last day of the data. */
export const PERIOD_START: Record<Period, string> = {
  '30d': addDays(DATA_END, -29),
  '13w': addDays(DATA_END, -90), // 13 full weeks, so no partial bucket at the end
  '12m': addDays(addMonths(DATA_END, -12), 1),
  '24m': addDays(addMonths(DATA_END, -24), 1),
}
