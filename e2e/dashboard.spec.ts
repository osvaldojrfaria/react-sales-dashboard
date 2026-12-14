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
