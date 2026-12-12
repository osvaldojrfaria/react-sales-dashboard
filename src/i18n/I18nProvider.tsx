import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createI18n, detectLocale, I18nContext, type Locale } from './context'

export function I18nProvider({ children, locale: initial }: { children: ReactNode; locale?: Locale }) {
  const [locale, setLocale] = useState<Locale>(() => initial ?? detectLocale())
  const value = useMemo(() => ({ ...createI18n(locale), setLocale }), [locale])

  useEffect(() => {
    document.documentElement.lang = value.tag
    localStorage.setItem('locale', locale)
  }, [locale, value.tag])

  return <I18nContext value={value}>{children}</I18nContext>
}
