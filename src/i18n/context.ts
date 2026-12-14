import { createContext, use } from 'react'
import { DATA_END } from '../api/meta'
import { daysBetween, toDate } from '../lib/dates'
import { en, pt, type MessageKey } from './messages'

export const LOCALES = { en: 'English', pt: 'Português' } as const
export type Locale = keyof typeof LOCALES
const TAGS: Record<Locale, string> = { en: 'en-US', pt: 'pt-BR' }
const MESSAGES = { en, pt }

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string

export function createI18n(locale: Locale) {
  const tag = TAGS[locale]
  const currency = new Intl.NumberFormat(tag, { style: 'currency', currency: 'USD' })
  const compact = new Intl.NumberFormat(tag, {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  })
  const signedCompact = new Intl.NumberFormat(tag, {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  const number = new Intl.NumberFormat(tag)
  const decimal = new Intl.NumberFormat(tag, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: 1 })
  const signedPercent = new Intl.NumberFormat(tag, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  const date = new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeZone: 'UTC' })
  const day = new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const month = new Intl.DateTimeFormat(tag, { month: 'short', year: '2-digit', timeZone: 'UTC' })
  const relative = new Intl.RelativeTimeFormat(tag, { numeric: 'auto' })
  const monthYear = new Intl.DateTimeFormat(tag, { month: 'long', year: 'numeric', timeZone: 'UTC' })

  const t: Translate = (key, vars = {}) =>
    MESSAGES[locale][key].replace(/\{(\w+)\}/g, (match, name: string) =>
      name in vars ? String(vars[name]) : match,
    )

  return {
    locale,
    tag,
    t,
    fmt: {
      currency: (n: number) => currency.format(n),
      compactCurrency: (n: number) => compact.format(n),
      // A true minus sign: lines never break between it and the amount.
      signedCompact: (n: number) => signedCompact.format(n).replace('-', '\u2212'),
      number: (n: number) => number.format(n),
      decimal: (n: number) => decimal.format(n),
      percent: (n: number) => percent.format(n),
      change: (n: number) => signedPercent.format(n),
      date: (iso: string) => date.format(toDate(iso)),
      day: (iso: string) => day.format(toDate(iso)),
      month: (iso: string) => month.format(toDate(iso)),
      monthYear: (iso: string) => monthYear.format(toDate(iso)),
      /** "3 days ago", "5 months ago": counted from the last day of data, the demo's "today". */
      ago: (iso: string) => {
        const days = daysBetween(iso, DATA_END)
        return days < 45
          ? relative.format(-days, 'day')
          : days < 548
            ? relative.format(-Math.round(days / 30.44), 'month')
            : relative.format(-Math.round(days / 365.25), 'year')
      },
    },
  }
}

export type I18n = ReturnType<typeof createI18n> & { setLocale: (locale: Locale) => void }

export const I18nContext = createContext<I18n | null>(null)

export function useI18n(): I18n {
  const i18n = use(I18nContext)
  if (!i18n) throw new Error('useI18n must be used inside <I18nProvider>')
  return i18n
}

export function detectLocale(): Locale {
  const saved = localStorage.getItem('locale')
  if (saved === 'en' || saved === 'pt') return saved
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}
