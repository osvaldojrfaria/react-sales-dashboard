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
  await page.goto(server.url)
  await page.getByRole('img', { name: /Line chart/ }).waitFor()
  await pause(1200)
  await page.getByRole('button', { name: 'Last 12 months' }).click()
  await pause(1500)
  await page.getByRole('link', { name: 'Orders' }).click()
  await page.getByRole('table').waitFor()
  await pause(800)
  await page.getByLabel('Status').selectOption('delivered')
  await pause(1000)
  await page.getByRole('searchbox').pressSequentially('Sato', { delay: 120 })
  await pause(1300)
  await page.getByRole('table').getByRole('link').first().click()
  await page.getByRole('dialog').locator('tbody tr').first().waitFor()
  await pause(1800)
  await page.keyboard.press('Escape')
  await pause(500)
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await pause(1000)
  await page.getByLabel('Language').selectOption('pt')
  await pause(1500)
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
  'fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
  'docs/demo.gif',
])
console.log('docs/demo.gif written')
