// README demo GIF. Usage: npm run build && node scripts/demo-gif.mjs (needs ffmpeg)
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startPreview } from './preview.mjs'
import { chromium } from '@playwright/test'

const size = { width: 1280, height: 800 }
const dir = mkdtempSync(join(tmpdir(), 'demo-'))
const server = await startPreview(4175)

const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: size, recordVideo: { dir, size } })
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('demo')) {
      sessionStorage.setItem('demo', '1')
      localStorage.setItem('theme', 'light')
      localStorage.setItem('locale', 'en')
    }
  })
  const page = await context.newPage()
  const pause = (ms) => page.waitForTimeout(ms)
  await page.goto(server.url + '/?period=12m')
  await page.getByRole('img', { name: /Line chart/ }).waitFor()
  await pause(1800)

  // Drag across the chart to zoom into a few months.
  const plot = page.locator('.hero .chart-plot')
  await plot.scrollIntoViewIfNeeded()
  const box = await plot.boundingBox()
  const y = box.y + box.height * 0.55
  await page.mouse.move(box.x + box.width * 0.32, y, { steps: 6 })
  await pause(500)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.62, y, { steps: 16 })
  await pause(600)
  await page.mouse.up()
  await pause(1600)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
  await pause(700)
  await page.getByLabel('Compare with').selectOption('year')
  await pause(2000)

  // Ask a question in plain words.
  await page.getByRole('button', { name: /^Search/ }).click()
  await pause(400)
  await page
    .getByRole('combobox', { name: /Search pages/ })
    .pressSequentially('cancelled orders in Europe last quarter', { delay: 45 })
  await page
    .getByRole('option', { name: /^Orders · Europe/ })
    .filter({ hasText: /\d+ orders/ })
    .waitFor()
  await pause(1400)
  await page.keyboard.press('Enter')
  await page.getByRole('table').waitFor()
  await pause(1500)

  // Open an order: the total flies into the detail panel.
  const row = page.getByRole('table').locator('tbody tr').first()
  await row.hover()
  await pause(500)
  await row.locator('td.c-date').click()
  await page.getByRole('dialog').getByRole('list', { name: 'Progress' }).waitFor()
  await pause(1800)
  await page.keyboard.press('Escape')
  await pause(800)

  // Customers: the avatar and name fly into the profile.
  await page.getByRole('link', { name: 'Customers', exact: true }).click()
  await page.getByRole('table').waitFor()
  await pause(1200)
  const customer = page.getByRole('table').locator('tbody tr').first()
  await customer.hover()
  await pause(500)
  await customer.getByRole('link').first().click()
  await page.getByRole('heading', { level: 2, name: 'Order history' }).waitFor()
  await pause(1800)

  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await pause(1000)
  await page.getByLabel('Language').selectOption('pt')
  await pause(1600)
  await context.close()
} finally {
  await browser.close()
  server.stop()
}

const video = join(
  dir,
  readdirSync(dir).find((f) => f.endsWith('.webm')),
)
execFileSync('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-i',
  video,
  '-vf',
  'fps=8,scale=880:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
  'docs/demo.gif',
])
console.log('docs/demo.gif written')
