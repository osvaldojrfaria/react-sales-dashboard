import { setupWorker } from 'msw/browser'
import { createDb } from './db'
import { generateDataset } from './generate'
import { createHandlers } from './handlers'

/** Starts the mock API in a service worker, with a realistic network delay. */
export async function startMockApi(): Promise<void> {
  const worker = setupWorker(...createHandlers(createDb(generateDataset()), { min: 250, max: 650 }))
  await worker.start({
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
    onUnhandledFrame: 'bypass',
    quiet: true,
  })
}
