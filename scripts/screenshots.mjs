// Screenshots for the README. Usage: npm run build && node scripts/screenshots.mjs
import { startPreview } from './preview.mjs'
import { chromium, devices } from '@playwright/test'

const server = await startPreview(4174)

const shots = [
  {
    file: 'overview-light',
    path: '/?period=12m',
    theme: 'light',
    device: { viewport: { width: 1440, height: 900 } },
  },
  {
    file: 'overview-dark',
    path: '/?period=13w',
    theme: 'dark',
    device: { viewport: { width: 1440, height: 900 } },
  },
  {
    file: 'orders-detail',
    path: '/orders?status=shipped',
    theme: 'light',
    open: true,
    device: { viewport: { width: 1440, height: 900 } },
  },
  { file: 'mobile-orders', path: '/orders', theme: 'dark', device: devices['Pixel 7'] },
  { file: 'mobile-overview', path: '/', theme: 'light', device: devices['Pixel 7'] },
]

const browser = await chromium.launch()
try {
  for (const shot of shots) {
    const context = await browser.newContext({
      ...shot.device,
      deviceScaleFactor: shot.device.deviceScaleFactor ?? 1,
    })
    await context.addInitScript((theme) => {
      localStorage.setItem('theme', theme)
      localStorage.setItem('locale', 'en')
    }, shot.theme)
    const page = await context.newPage()
    await page.goto(server.url + shot.path)
    await page
      .locator('.skeleton')
      .first()
      .waitFor({ state: 'detached' })
      .catch(() => {})
    await page.locator('main .kpis, main > .table-wrap').first().waitFor()
    if (shot.open) {
      await page.getByRole('table').getByRole('link').first().click()
      await page.getByRole('dialog').locator('tbody tr').first().waitFor()
    }
    await page.waitForTimeout(1600)
    await page.screenshot({ path: `docs/screenshots/${shot.file}.png` })
    await context.close()
  }
} finally {
  await browser.close()
  server.stop()
}
