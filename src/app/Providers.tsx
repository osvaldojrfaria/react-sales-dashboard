import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { I18nProvider } from '../i18n/I18nProvider'
import type { Locale } from '../i18n/context'
import { ThemeProvider } from '../theme/ThemeProvider'
import { ToastProvider } from '../toast/ToastProvider'

export function Providers({
  client,
  locale,
  children,
}: {
  client: QueryClient
  locale?: Locale
  children: ReactNode
}) {
  return (
    <QueryClientProvider client={client}>
      <I18nProvider locale={locale}>
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </I18nProvider>
    </QueryClientProvider>
  )
}
