import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { waitForBackend } from '../api/client'
import { parseOrderQuery } from '../api/query'
import { renderApp } from '../test/render'
import { dataset, db, server } from '../test/server'

const regionName = {
  na: 'North America',
  eu: 'Europe',
  latam: 'Latin America',
  apac: 'Asia Pacific',
  mea: 'Middle East & Africa',
}
const failWith = (status: number) => http.get('*/api/*', () => new HttpResponse(null, { status }))

describe('overview', () => {
  it('shows the KPIs for the period in the URL', async () => {
    const { user, search } = renderApp('/?period=30d')
    const kpis = db.summary({ period: '30d' }).kpis
    const revenue = await screen.findByRole('heading', { name: 'Revenue', level: 2 })
    expect(revenue.parentElement).toHaveTextContent(
      new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(kpis.revenue.current),
    )
    expect(screen.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Last 24 months' }))
    expect(search().get('period')).toBe('24m')
    expect(await screen.findAllByText('No earlier period in the data')).toHaveLength(3)
    expect(document.querySelector('.hero-note')).toHaveTextContent('No earlier period in the data')
  })

  it('states the finding as the headline and cross-filters the page', async () => {
    const { user, router, search } = renderApp('/?period=12m')
    const s = db.summary({ period: '12m' })
    const change = (s.kpis.revenue.current - s.kpis.revenue.previous!) / s.kpis.revenue.previous!
    const pct = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 }).format(
      Math.abs(change),
    )
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: `Revenue ${change > 0 ? 'up' : 'down'} ${pct} in the last 12 months`,
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Line chart: revenue/ })).toBeInTheDocument()
    expect(screen.getAllByText('Previous period').length).toBeGreaterThan(0)
    // The cards below the chart render right after the headline.
    expect(await screen.findByRole('heading', { name: 'Orders by status' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sales channels' })).toBeInTheDocument()

    // Clicking a region filters every figure on the page; the URL keeps the filter.
    const top = s.revenueByRegion[0]
    await user.click(screen.getByRole('button', { name: new RegExp(`^${regionName[top.region]}`) }))
    expect(search().get('region')).toBe(top.region)
    const filtered = db.summary({ period: '12m', region: top.region })
    const orders = new Intl.NumberFormat('en-US').format(filtered.kpis.orders.current)
    expect(await screen.findByRole('link', { name: `View ${orders} orders` })).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: new RegExp(`^${regionName[top.region]}`), pressed: true }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Region')).toHaveValue(top.region)

    // Channels filter too, and the drill-down keeps both filters.
    await user.click(screen.getByRole('button', { name: /^Mobile app/ }))
    expect(search().get('channel')).toBe('mobile')
    const both = db.summary({ period: '12m', region: top.region, channel: 'mobile' }).kpis.orders.current
    await user.click(await screen.findByRole('link', { name: `View ${both} orders` }))
    expect(router.state.location.pathname).toBe('/orders')
    expect(router.state.location.search).toBe(
      `?from=${s.from}&to=${s.to}&region=${top.region}&channel=mobile`,
    )
    expect(await screen.findByLabelText('Channel')).toHaveValue('mobile')
  })

  it('clears the filters', async () => {
    const { user, search } = renderApp('/?period=12m&region=eu&channel=web')
    await user.click(await screen.findByRole('button', { name: 'Clear filters' }))
    expect(search().get('region')).toBeNull()
    expect(search().get('channel')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  })

  it('shows any date range and compares it with the same period last year', async () => {
    const { user, search } = renderApp('/?period=12m')
    await screen.findByRole('heading', { level: 1, name: /in the last 12 months$/ })
    await user.click(screen.getByRole('button', { name: 'Custom' }))
    const panel = screen.getByRole('form', { name: 'Custom range' })
    expect(within(panel).getByLabelText('From')).toHaveFocus()
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: '2026-05-31' } })
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: '2026-03-01' } })
    await user.click(within(panel).getByRole('button', { name: 'Apply' }))
    // Dates typed the wrong way round are swapped, and the panel closes.
    expect([search().get('from'), search().get('to')]).toEqual(['2026-03-01', '2026-05-31'])
    expect(screen.queryByRole('form', { name: 'Custom range' })).not.toBeInTheDocument()
    const s = db.summary({ period: 'custom', from: '2026-03-01', to: '2026-05-31' })
    expect(await screen.findByRole('heading', { level: 1, name: /from .+ to .+2026$/ })).toBeInTheDocument()
    expect(
      await screen.findByText(new RegExp(`^${s.kpis.orders.current.toLocaleString('en-US')} orders`)),
    ).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Compare with'), 'year')
    expect(search().get('compare')).toBe('year')
    expect(await screen.findAllByText('vs same period last year')).toHaveLength(3)
    expect(screen.getByRole('heading', { level: 1, name: /year over year$/ })).toBeInTheDocument()

    // A preset drops the custom range but keeps the comparison.
    await user.click(screen.getByRole('button', { name: 'Last 13 weeks' }))
    expect(search().get('from')).toBeNull()
    expect(search().get('compare')).toBe('year')
  })

  it('states the total, not an infinite change, after a period without sales', async () => {
    renderApp('/?from=2026-02-10&to=2026-02-10&region=mea&channel=marketplace')
    const title = await screen.findByRole('heading', { level: 1, name: /in revenue on Feb 10, 2026$/ })
    expect(title).not.toHaveTextContent('∞')
    expect(screen.getByText(/^1 order at .+ compared with Feb 9, 2026\.$/)).toBeInTheDocument()
    expect(await screen.findByText('No earlier revenue to compare with.')).toBeInTheDocument()
    expect(screen.getAllByText('Was 0').length).toBeGreaterThan(0)
  })

  it('explains the change with a revenue bridge and highlights', async () => {
    const { user } = renderApp('/?period=12m')
    const s = db.summary({ period: '12m' })
    const compact = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      maximumFractionDigits: 1,
      signDisplay: 'exceptZero',
    })
    expect(await screen.findByRole('heading', { name: 'What changed' })).toBeInTheDocument()
    const bridge = screen.getByRole('list', { name: 'Revenue bridge' })
    // Previous period, one bar per region that moved, this period.
    expect(within(bridge).getAllByRole('listitem')).toHaveLength(2 + s.drivers!.region.length)
    await user.click(screen.getByRole('button', { name: 'Volume × price' }))
    expect(within(bridge).getAllByRole('listitem')).toHaveLength(4)
    expect(bridge).toHaveTextContent(compact.format(s.drivers!.volume))
    expect(bridge).toHaveTextContent(compact.format(s.drivers!.price))
    expect(screen.getByText(/^Forecast for the next 3 months: about/)).toBeInTheDocument()
  })

  it('skips the forecast when there are too few orders', async () => {
    renderApp('/?period=30d&channel=mobile')
    expect(await screen.findByText(/^Too few orders per day for a reliable forecast/)).toBeInTheDocument()
    expect(screen.queryByText('Forecast, 80% range')).not.toBeInTheDocument()
  })

  it('maps revenue by region and shows orders per day', async () => {
    renderApp('/?period=12m')
    const { daily } = db.summary({ period: '12m' })
    const busiest = daily.reduce((best, d) => (d.orders > best.orders ? d : best))
    expect(await screen.findByRole('heading', { name: 'Orders per day' })).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: new RegExp(`Busiest day: .*, ${busiest.orders} orders`) }),
    ).toBeInTheDocument()
    expect(screen.getByText('Weekday average')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelectorAll('.map-region')).toHaveLength(5))
  })

  it('shows totals without a comparison when there is no earlier period', async () => {
    renderApp('/?period=24m')
    expect(
      await screen.findByRole('heading', { level: 1, name: /in revenue in the last 24 months$/ }),
    ).toBeInTheDocument()
    expect(document.querySelector('.legend')).not.toBeInTheDocument()
  })

  it('shows an error with a retry that works', async () => {
    server.use(failWith(500))
    const { user } = renderApp('/')
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the data.')
    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Revenue', level: 2 })).toBeInTheDocument()
  })
})

describe('orders', () => {
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)

  it('filters on the server and keeps filters in the URL', async () => {
    const { user, search } = renderApp('/orders?page=3')
    await screen.findByRole('table')
    await user.selectOptions(screen.getByLabelText('Status'), 'cancelled')
    await waitFor(() => expect(rows().every((r) => r.textContent?.includes('Cancelled'))).toBe(true))
    expect(search().get('status')).toBe('cancelled')
    expect(search().get('page')).toBeNull()
    const total = db.listOrders({
      page: 1,
      size: 25,
      sort: 'date',
      dir: 'desc',
      q: '',
      status: 'cancelled',
    }).total
    expect(screen.getByText(`${total} orders`)).toBeInTheDocument()
  })

  it('sets the dates from a shortcut, and shows when they match none', async () => {
    const { user, search } = renderApp('/orders')
    const period = await screen.findByLabelText('Period')
    await user.selectOptions(period, '30d')
    expect([search().get('from'), search().get('to')]).toEqual(['2026-11-01', '2026-11-30'])
    expect(period).toHaveValue('30d')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-05' } })
    expect(period).toHaveValue('custom')
    await user.selectOptions(period, '')
    expect(search().get('from')).toBeNull()
    expect(search().get('to')).toBeNull()
  })

  it('searches after the user stops typing', async () => {
    const { user, search } = renderApp('/orders')
    await screen.findByRole('table')
    await user.type(screen.getByRole('searchbox'), 'SO-10002')
    await waitFor(() => expect(search().get('q')).toBe('SO-10002'))
    await waitFor(() => expect(rows()).toHaveLength(1))
  })

  it('sorts by a column header', async () => {
    const { user, search } = renderApp('/orders')
    await screen.findByRole('table')
    const header = screen.getByRole('columnheader', { name: /Total/ })
    await user.click(within(header).getByRole('button'))
    await waitFor(() => expect(header).toHaveAttribute('aria-sort', 'descending'))
    expect(search().get('sort')).toBe('total')
    await user.click(within(header).getByRole('button'))
    await waitFor(() => expect(search().get('dir')).toBe('asc'))
  })

  it('pages through results', async () => {
    const { user, search } = renderApp('/orders?size=10')
    await screen.findByRole('table')
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await waitFor(() => expect(search().get('page')).toBe('2'))
    expect(await screen.findByText(/Page 2 of/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Rows per page'), '50')
    await waitFor(() => expect(rows()).toHaveLength(50))
  })

  it('shows an empty state, then clears the filters', async () => {
    const { user, search } = renderApp('/orders?q=nobody-here&size=50')
    expect(await screen.findByText('Nothing matches these filters.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await screen.findByRole('table')
    expect(search().toString()).toBe('size=50')
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })

  it('opens the order detail and closes it with Escape, keeping the filters', async () => {
    const order = dataset.orders.find((o) => o.status === 'delivered')!
    const { user, router } = renderApp(`/orders?q=${order.id}`)
    await user.click(await screen.findByRole('link', { name: order.id }))
    const dialog = await screen.findByRole('dialog', { name: `Order ${order.id}` })
    expect(await within(dialog).findByText(order.items[0].productName)).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: order.customerName })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe('/orders')
    expect(router.state.location.search).toBe(`?q=${order.id}`)
  })

  it('filters by status and month from the charts in the header', async () => {
    const { user, search } = renderApp('/orders')
    await screen.findByRole('table')
    const statuses = screen.getByRole('heading', { name: 'Orders by status' }).parentElement!
    await user.click(within(statuses).getByRole('button', { name: /^Cancelled/ }))
    expect(search().get('status')).toBe('cancelled')
    // The month bars are a mouse shortcut for the date fields.
    const march = () => document.querySelector<HTMLElement>('[data-month="2026-03-01"]')!
    await user.click(march())
    expect(search().get('from')).toBe('2026-03-01')
    expect(search().get('to')).toBe('2026-03-31')
    await waitFor(() =>
      expect(rows().every((r) => r.textContent?.includes('Cancelled') && r.textContent.includes('Mar'))).toBe(
        true,
      ),
    )
    // Same month again: back to all dates.
    await user.click(march())
    expect(search().get('from')).toBeNull()
  })

  it('shows the order progress and steps to the next order in the list', async () => {
    const { user, router } = renderApp('/orders?status=delivered')
    await screen.findByRole('table')
    const first = within(rows()[0]).getByRole('link').textContent!
    const second = within(rows()[1]).getByRole('link').textContent!
    await user.click(within(rows()[0]).getByRole('link'))
    const dialog = await screen.findByRole('dialog', { name: `Order ${first}` })
    const progress = await within(dialog).findByRole('list', { name: 'Progress' })
    expect(
      within(progress)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      expect.stringMatching(/^Order placed/),
      expect.stringMatching(/^Handed to carrier/),
      expect.stringMatching(/^Delivered to customer/),
    ])
    expect(within(dialog).getByRole('button', { name: 'Previous order' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Next order' }))
    expect(await screen.findByRole('dialog', { name: `Order ${second}` })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?status=delivered')
  })

  it('tells when an order does not exist', async () => {
    renderApp('/orders/SO-1')
    expect(await screen.findByText('This order does not exist.')).toBeInTheDocument()
  })

  it('exports the filtered rows as CSV', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:orders')
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const { user } = renderApp('/orders?status=cancelled')
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() => expect(click).toHaveBeenCalled())
    const csv = await createObjectURL.mock.calls[0][0].text()
    expect(csv.startsWith('id,date,customer')).toBe(true)
    expect(
      csv
        .split('\r\n')
        .slice(1, -1)
        .every((line) => line.includes(',cancelled,')),
    ).toBe(true)
    click.mockRestore()
  })

  it('shows an error when the export fails', async () => {
    const { user } = renderApp('/orders')
    await screen.findByRole('table')
    server.use(failWith(503))
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The export failed.')
  })
})

describe('customers', () => {
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)

  it('lists customers by total spent and opens one with its history', async () => {
    const { user } = renderApp('/customers')
    const table = await screen.findByRole('table')
    const first = within(table).getAllByRole('link')[0]
    const name = first.textContent ?? ''
    await user.click(first)
    expect(await screen.findByRole('heading', { name, level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Order history' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'All customers' }))
    expect(await screen.findByRole('heading', { name: 'Customers', level: 1 })).toBeInTheDocument()
  })

  it('filters by region and search', async () => {
    const customer = dataset.customers[3]
    const { user, search } = renderApp('/customers')
    await screen.findByRole('table')
    await user.selectOptions(screen.getByLabelText('Region'), customer.region)
    await user.type(screen.getByRole('searchbox'), customer.email)
    await waitFor(() => expect(search().get('q')).toBe(customer.email))
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2))
  })

  it('filters by activity from the chart in the header', async () => {
    const { user, search } = renderApp('/customers')
    await screen.findByRole('table')
    const activity = screen.getByRole('heading', { name: 'Activity', level: 2 }).parentElement!
    await user.click(within(activity).getByRole('button', { name: /^Lapsed/ }))
    expect(search().get('activity')).toBe('lapsed')
    await waitFor(() => expect(rows().every((r) => r.textContent?.includes('Lapsed'))).toBe(true))
    const lapsed =
      dataset.customers.length -
      db.listCustomers({ page: 1, size: 25, sort: 'name', dir: 'asc', q: '', activity: 'active' }).total -
      db.listCustomers({ page: 1, size: 25, sort: 'name', dir: 'asc', q: '', activity: 'atRisk' }).total
    expect(screen.getByText(`${lapsed} customers`)).toBeInTheDocument()
  })

  it('shows a customer with their spend per month and the first orders', async () => {
    const customer = db.listCustomers({ page: 1, size: 1, sort: 'orders', dir: 'desc', q: '' }).items[0]
    const { user } = renderApp(`/customers/${customer.id}`)
    expect(await screen.findByRole('heading', { name: customer.name, level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Spend per month' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What they buy' })).toBeInTheDocument()
    expect(rows()).toHaveLength(12)
    await user.click(screen.getByRole('button', { name: `Show all ${customer.orders} orders` }))
    expect(rows()).toHaveLength(customer.orders)
  })

  it('handles an unknown customer', async () => {
    renderApp('/customers/C-9999')
    expect(await screen.findByText('This customer does not exist.')).toBeInTheDocument()
  })

  it('retries a customer that failed to load', async () => {
    server.use(failWith(500))
    renderApp('/customers/C-0001')
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('app shell', () => {
  it('keeps the layout when a page crashes', async () => {
    server.use(http.get('*/api/summary', () => HttpResponse.json({ broken: true })))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user } = renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Orders' }))
    expect(await screen.findByRole('table')).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('switches theme and language, and remembers both', async () => {
    const { user } = renderApp('/')
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('theme')).toBe('dark')

    await user.selectOptions(screen.getByLabelText('Language'), 'pt')
    expect(await screen.findByRole('link', { name: 'Visão geral' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('pt-BR')
    expect(localStorage.getItem('locale')).toBe('pt')
  })

  it('opens the command palette with Ctrl+K and jumps to a customer', async () => {
    const { user, router } = renderApp('/orders')
    const customer = dataset.customers[0]
    await screen.findByRole('table')
    const opener = screen.getByRole('searchbox')
    opener.focus()
    await user.keyboard('{Control>}k{/Control}')
    const input = await screen.findByRole('combobox', { name: /Search pages/ })
    expect(input).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()

    await user.click(screen.getByRole('button', { name: /^Search/ }))
    await user.type(screen.getByRole('combobox', { name: /Search pages/ }), customer.name)
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${customer.name}`) }))
    expect(router.state.location.pathname).toBe(`/customers/${customer.id}`)
  })

  it('answers a question typed in the palette and opens the answer', async () => {
    const { user, router, search } = renderApp('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    await user.type(
      await screen.findByRole('combobox', { name: /Search pages/ }),
      'cancelled orders in Europe last quarter',
    )
    const expected = db.listOrders({
      ...parseOrderQuery(new URLSearchParams()),
      status: 'cancelled',
      region: 'eu',
      from: '2026-07-01',
      to: '2026-09-30',
    }).total
    const option = await screen.findByRole('option', { name: /^Orders · Europe · Cancelled · / })
    await waitFor(() => expect(option).toHaveTextContent(`${expected} orders`))
    expect(option).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Enter}')
    expect(router.state.location.pathname).toBe('/orders')
    expect(Object.fromEntries(search())).toEqual({
      status: 'cancelled',
      region: 'eu',
      from: '2026-07-01',
      to: '2026-09-30',
    })
  })

  it('suggests questions that fill in the search', async () => {
    const { user } = renderApp('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    const input = await screen.findByRole('combobox', { name: /Search pages/ })
    await user.click(screen.getByRole('option', { name: 'business customers at risk' }))
    expect(input).toHaveValue('business customers at risk')
    expect(input).toHaveFocus()
    expect(await screen.findByRole('option', { name: /^Customers · Business · At risk/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('runs palette actions from the keyboard', async () => {
    const { user } = renderApp('/')
    await screen.findByRole('heading', { level: 1 })
    await user.keyboard('{Control>}k{/Control}')
    await user.type(await screen.findByRole('combobox', { name: /Search pages/ }), 'dark')
    expect(screen.getByRole('option', { name: 'Switch to dark theme' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('shows a not found page', async () => {
    renderApp('/nowhere', { locale: 'pt' })
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
  })
})

describe('start-up', () => {
  afterEach(() => waitForBackend(Promise.resolve()))

  it('renders the page while the mock API starts, then loads the data', async () => {
    let start = () => {}
    waitForBackend(new Promise<void>((resolve) => (start = resolve)))
    renderApp('/orders')
    expect(await screen.findByRole('heading', { level: 1, name: 'Orders' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    start()
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })

  it('shows an error, not a blank page, when the mock API cannot start', async () => {
    waitForBackend(Promise.reject(new Error('no service worker')))
    renderApp('/orders')
    expect(await screen.findByText('Could not load the data.')).toBeInTheDocument()
  })
})
