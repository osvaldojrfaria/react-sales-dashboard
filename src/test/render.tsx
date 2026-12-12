import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { createQueryClient } from '../api/queries'
import { Providers } from '../app/Providers'
import { routes } from '../app/routes'
import type { Locale } from '../i18n/context'

/** Renders the whole app at a URL, against the mock API (MSW in Node). */
export function renderApp(path = '/', { locale = 'en' as Locale } = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const client = createQueryClient()
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } })
  const user = userEvent.setup()
  const view = render(
    <Providers client={client} locale={locale}>
      <RouterProvider router={router} />
    </Providers>,
  )
  const search = () => new URLSearchParams(router.state.location.search)
  return { ...view, user, router, search }
}
