import { defineConfig, devices } from '@playwright/test'

// Runs against the production build (npm run build first; scripts/verify.sh does it).
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 2,
  forbidOnly: true,
  // The mock API adds 250–650 ms per request; leave room on a busy machine.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure', reducedMotion: 'reduce' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort --bypass-lock',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
})
