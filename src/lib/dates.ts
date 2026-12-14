const DAY_MS = 86_400_000

/** Dates are plain `YYYY-MM-DD` strings in UTC: no time zones, no surprises. */
export const toDate = (iso: string): Date => new Date(`${iso}T00:00:00Z`)
export const toIso = (date: Date): string => date.toISOString().slice(0, 10)

export const addDays = (iso: string, days: number): string =>
  toIso(new Date(toDate(iso).getTime() + days * DAY_MS))

export const daysBetween = (from: string, to: string): number =>
  Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY_MS)

export function addMonths(iso: string, months: number): string {
  const date = toDate(iso)
  date.setUTCMonth(date.getUTCMonth() + months)
  return toIso(date)
}

export const isIsoDate = (value: string): boolean =>
  // The round trip rejects days that do not exist, such as February 31.
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(toDate(value).getTime()) &&
  toIso(toDate(value)) === value
