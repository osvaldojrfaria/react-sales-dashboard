// Screenshots for the README. Usage: npm run build && node scripts/screenshots.mjs
import { startPreview } from './preview.mjs'
import { chromium, devices } from '@playwright/test'

const server = await startPreview(4174)
const desktop = { viewport: { width: 1440, height: 900 } }

const shots = [
  { file: 'overview-light', path: '/?period=12m', theme: 'light', device: desktop },
  { file: 'overview-dark', path: '/?period=13w&compare=year', theme: 'dark', device: desktop },
  {
    file: 'what-changed',
    path: '/?period=12m',
    theme: 'light',
    device: desktop,
    // The revenue bridge and the highlights, right under the header card.
    act: (page) => page.locator('.drivers').scrollIntoViewIfNeeded(),
    clip: '.drivers',
  },
  {
    file: 'ask',
    path: '/?period=12m',
    theme: 'light',
    device: desktop,
    act: async (page) => {
      await page.getByRole('button', { name: /^Search/ }).click()
      await page
        .getByRole('combobox', { name: /Search pages/ })
        .pressSequentially('cancelled orders in Europe last quarter')
      await page
        .getByRole('option', { name: /^Orders · Europe/ })
        .filter({ hasText: /\d+ orders/ })
        .waitFor()
    },
  },
  {
    file: 'orders-detail',
    path: '/orders?status=shipped',
    theme: 'light',
    device: desktop,
    act: async (page) => {
      await page.getByRole('table').getByRole('link').first().click()
      await page.getByRole('dialog').getByRole('list', { name: 'Progress' }).waitFor()
    },
  },
  { file: 'customers-dark', path: '/customers', theme: 'dark', device: desktop },
  { file: 'customer', path: '/customers/C-0042', theme: 'light', device: desktop },
  { file: 'mobile-overview', path: '/?period=12m', theme: 'light', device: devices['Pixel 7'] },
  {
    file: 'mobile-orders',
    path: '/orders',
    theme: 'dark',
    device: devices['Pixel 7'],
    // The orders as cards, below the header figures.
    act: (page) => page.evaluate(() => document.querySelector('.list-toolbar').scrollIntoView()),
  },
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
    await page.locator('main h1').first().waitFor()
    await page
      .locator('.skeleton')
      .first()
      .waitFor({ state: 'detached' })
      .catch(() => {})
    // Let the number and chart animations finish.
    await page.waitForTimeout(1600)
    if (shot.act) {
      await shot.act(page)
      await page.waitForTimeout(900)
    }
    const path = `docs/screenshots/${shot.file}.png`
    if (shot.clip) await page.locator(shot.clip).screenshot({ path })
    else await page.screenshot({ path })
    await context.close()
  }
} finally {
  await browser.close()
  server.stop()
}
