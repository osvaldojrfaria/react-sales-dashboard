import { expect, test } from './fixtures'

test('overview: KPIs, charts and period switch', async ({ page, a11y }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Revenue', level: 2, exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: /Line chart: revenue/ })).toBeVisible()
  await expect(page.locator('.recharts-line-curve').first()).toBeVisible()
  await a11y(page)

  await page.getByRole('button', { name: 'Last 12 months' }).click()
  await expect(page).toHaveURL(/period=12m/)
  await expect(page.getByRole('button', { name: 'Last 12 months' })).toHaveAttribute('aria-pressed', 'true')
})

test('overview: cross-filter, revenue bridge and drill-down', async ({ page, a11y }) => {
  await page.goto('/?period=12m')
  await page.getByRole('button', { name: /^Europe/ }).click()
  await expect(page).toHaveURL(/region=eu/)
  await expect(page.locator('.kicker-tag')).toHaveText('Europe')
  // With a region chosen, the bridge breaks the change down by channel.
  await expect(page.getByRole('button', { name: 'Region', exact: true })).toBeDisabled()
  await expect(page.getByRole('list', { name: 'Revenue bridge' })).toContainText('Marketplace')
  await expect(page.getByText(/^Forecast for the next 3 months/)).toBeVisible()
  await a11y(page)

  await page.getByRole('link', { name: /^View \d+ orders/ }).click()
  await expect(page).toHaveURL(/\/orders\?from=2025-12-01&to=2026-11-30&region=eu/)
  await expect(page.getByLabel('Region', { exact: true })).toHaveValue('eu')
})

test('overview: any date range, by drag or by dates, compared with last year', async ({
  page,
  a11y,
  isMobile,
}) => {
  await page.goto('/?period=12m')
  await expect(page.locator('.recharts-line-curve').first()).toBeVisible()
  if (!isMobile) {
    // Drag across the chart to zoom in (a mouse shortcut for the date fields).
    await page.locator('.hero .chart-plot').scrollIntoViewIfNeeded()
    const plot = (await page.locator('.hero .chart-plot').boundingBox())!
    await page.mouse.move(plot.x + plot.width * 0.3, plot.y + plot.height / 2)
    await expect(page.locator('.hero .tooltip')).toBeVisible()
    await page.mouse.down()
    await page.mouse.move(plot.x + plot.width * 0.6, plot.y + plot.height / 2, { steps: 8 })
    await page.mouse.up()
    await expect(page).toHaveURL(/from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}/)
  }
  await page.getByRole('button', { name: 'Custom' }).click()
  const panel = page.getByRole('form', { name: 'Custom range' })
  await panel.getByLabel('From').fill('2026-03-01')
  await panel.getByLabel('To').fill('2026-05-31')
  await a11y(page)
  await panel.getByRole('button', { name: 'Apply' }).click()
  await expect(page).toHaveURL(/from=2026-03-01&to=2026-05-31/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Mar 1')
  await page.getByLabel('Compare with').selectOption('year')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('year over year')
  await expect(page.getByText('vs same period last year').first()).toBeVisible()
})

test('ask your data: a question becomes the filtered page', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.keyboard.press('Control+k')
  await page
    .getByRole('combobox', { name: /Search pages/ })
    .fill('pedidos cancelados na Europa no último trimestre')
  await expect(page.getByRole('option', { name: /^Orders · Europe · Cancelled/ })).toContainText(/\d+ orders/)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/orders\?region=eu&status=cancelled&from=2026-07-01&to=2026-09-30/)
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('cancelled')
})

test('orders: filter, sort, detail panel, deep link', async ({ page, a11y }) => {
  await page.goto('/orders')
  const rows = page.getByRole('table').getByRole('row')
  await expect(rows).toHaveCount(26)

  await page.getByLabel('Status').selectOption('cancelled')
  await page.getByLabel('Region').selectOption('eu')
  await expect(page).toHaveURL(/status=cancelled.*region=eu|region=eu.*status=cancelled/)
  await expect(rows.nth(1)).toContainText('Cancelled')

  await page.getByRole('button', { name: /^Total/ }).click()
  await expect(page.getByRole('columnheader', { name: /Total/ })).toHaveAttribute('aria-sort', 'descending')
  await a11y(page)

  const firstId = (await rows.nth(1).getByRole('link').textContent()) ?? ''
  await rows.nth(1).getByRole('link').click()
  const dialog = page.getByRole('dialog', { name: `Order ${firstId}` })
  await expect(dialog.getByText('Cancelled', { exact: true })).toBeVisible()
  await a11y(page)

  // The URL alone rebuilds the screen: filters, sort and the open order.
  await page.reload()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByLabel('Status')).toHaveValue('cancelled')
  await expect(page).toHaveURL(/sort=total/)
})

test('orders: CSV export downloads the filtered rows', async ({ page }) => {
  await page.goto('/orders?status=processing')
  await expect(page.getByRole('table')).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('orders.csv')
  const lines = (await (await file.createReadStream()).toArray()).join('').trim().split('\r\n')
  expect(lines[0]).toBe('id,date,customer,region,channel,status,items,total')
  expect(lines.slice(1).every((line) => line.includes(',processing,'))).toBe(true)
})

test('customers: search, open a customer, follow an order', async ({ page, a11y }) => {
  await page.goto('/customers')
  const first = page.getByRole('table').getByRole('link').first()
  const name = (await first.textContent()) ?? ''
  await page.getByRole('searchbox').fill(name)
  await expect(page).toHaveURL(/q=/)
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(2)
  await page.getByRole('table').getByRole('link', { name }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  await a11y(page)

  await page.getByRole('table').getByRole('link').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('dark theme and Portuguese, both remembered', async ({ page, a11y }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await page.getByLabel('Language').selectOption('pt')
  await expect(page.getByRole('heading', { name: 'Visão geral', level: 1 })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('heading', { name: 'Receita', level: 2, exact: true })).toBeVisible()
  await a11y(page)

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
  await page.getByRole('link', { name: 'Pedidos', exact: true }).click()
  await expect(page.getByRole('table')).toBeVisible()
  await a11y(page)
})

test('keyboard: skip link and focus trap in the detail panel', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard flow is a desktop concern')
  await page.goto('/orders')
  await expect(page.getByRole('table')).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()

  await page.getByRole('table').getByRole('link').first().click()
  const close = page.getByRole('dialog').getByRole('button', { name: 'Close' })
  await expect(close).toBeFocused()
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
  await expect(page.getByRole('dialog')).toContainText(
    await page.evaluate(() => document.activeElement?.textContent ?? ''),
  )
})

test('command palette: find an order by number', async ({ page, a11y }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.keyboard.press('Control+k')
  const input = page.getByRole('combobox', { name: /Search pages/ })
  await expect(input).toBeFocused()
  await input.fill('SO-10042')
  await expect(page.getByRole('option', { name: /SO-10042/ })).toBeVisible()
  await a11y(page)
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('option', { name: /SO-10042/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/orders\/SO-10042/)
  await expect(page.getByRole('dialog')).toContainText('SO-10042')
})
