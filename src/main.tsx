import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { waitForBackend } from './api/client'
import { createQueryClient } from './api/queries'
import { Providers } from './app/Providers'
import { preloadPages, routes } from './app/routes'
import '@fontsource/red-hat-display/700.css'
import '@fontsource/red-hat-text/400.css'
import '@fontsource/red-hat-text/500.css'
import '@fontsource/red-hat-text/600.css'
import './styles.css'

// The mock API (MSW + generated data) is its own chunk. The page renders meanwhile; requests wait.
waitForBackend(import('./mocks/browser').then(({ startMockApi }) => startMockApi()))

const router = createBrowserRouter(routes, { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers client={createQueryClient()}>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
)

preloadPages()
