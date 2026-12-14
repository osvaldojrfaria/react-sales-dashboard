import { describe, expect, it } from 'vitest'
import { parseCustomerQuery, parseOrderQuery, parseOverviewQuery } from '../api/query'
import { createDb } from './db'
import { generateDataset } from './generate'

const data = generateDataset()
const db = createDb(data)
const orders = (params: string) => db.listOrders(parseOrderQuery(new URLSearchParams(params)))

describe('listOrders', () => {
  it('defaults to newest first, 25 per page', () => {
    const page = orders('')
    expect(page.items).toHaveLength(25)
    expect(page.total).toBe(data.orders.length)
    expect(page.items[0].date >= page.items[24].date).toBe(true)
    expect(page.items[0]).not.toHaveProperty('items')
  })

  it('filters by status, region, dates and text together', () => {
    const page = orders('status=cancelled&region=eu&from=2026-01-01&to=2026-06-30&size=100')
    expect(page.total).toBeGreaterThan(0)
    for (const o of page.items) {
      expect(o).toMatchObject({ status: 'cancelled', region: 'eu' })
      expect(o.date >= '2026-01-01' && o.date <= '2026-06-30').toBe(true)
    }
    const name = data.orders[0].customerName
    expect(orders(`q=${name.toLowerCase()}`).items.every((o) => o.customerName === name)).toBe(true)
    expect(orders('q=SO-10001').items[0].id).toBe('SO-10001')
  })

  it('sorts both ways, with a stable tie-break', () => {
    const asc = orders('sort=total&dir=asc').items.map((o) => o.total)
    expect(asc).toEqual([...asc].sort((a, b) => a - b))
    const desc = orders('sort=customerName&dir=desc').items.map((o) => o.customerName)
    expect(desc).toEqual([...desc].sort().reverse())
  })

  it('clamps a page past the end to the last page', () => {
    const page = orders('status=processing&page=999&size=10')
    expect(page.page).toBe(Math.ceil(page.total / 10))
  })

  it('ignores invalid parameters', () => {
    expect(
      parseOrderQuery(new URLSearchParams('size=7&sort=drop&dir=x&status=lost&from=2026-13-45')),
    ).toEqual({
      page: 1,
      size: 25,
      sort: 'date',
      dir: 'desc',
      q: '',
      region: undefined,
      status: undefined,
      from: undefined,
      to: undefined,
    })
  })
})

describe('exportOrders', () => {
  it('exports every filtered row, not one page', () => {
    const query = parseOrderQuery(new URLSearchParams('status=cancelled'))
    const lines = db.exportOrders(query).trim().split('\r\n')
    expect(lines[0]).toBe('id,date,customer,region,channel,status,items,total')
    expect(lines).toHaveLength(db.listOrders(query).total + 1)
  })
})

describe('summary', () => {
  it('splits revenue consistently across series and regions', () => {
    const s = db.summary({ period: '12m' })
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
    expect(sum(s.revenueSeries.map((p) => p.revenue))).toBeCloseTo(s.kpis.revenue.current, 0)
    expect(sum(s.revenueByRegion.map((r) => r.revenue))).toBeCloseTo(s.kpis.revenue.current, 0)
    expect(s.revenueSeries).toHaveLength(12)
    expect(s.granularity).toBe('month')
    expect(s.topProducts).toHaveLength(5)
  })

  it('aligns the previous period bucket by bucket', () => {
    const s = db.summary({ period: '13w' })
    expect(s.previousTo).toBe('2026-08-31')
    expect(s.revenueSeries.every((p) => p.previous !== null && p.previousDate! < s.from)).toBe(true)
    const sum = s.revenueSeries.reduce((a, p) => a + p.previous!, 0)
    expect(sum).toBeCloseTo(s.kpis.revenue.previous!, 0)
    expect(db.summary({ period: '24m' }).revenueSeries.every((p) => p.previous === null)).toBe(true)
  })

  it('splits orders by status and channel', () => {
    const s = db.summary({ period: '12m' })
    const byStatus = s.statusMix.reduce((a, x) => a + x.orders, 0)
    expect(byStatus).toBe(s.kpis.orders.current)
    expect(s.channelMix.reduce((a, x) => a + x.orders, 0)).toBe(byStatus)
    const cancelled = s.statusMix.find((x) => x.status === 'cancelled')!.orders
    expect(cancelled / byStatus).toBeCloseTo(s.kpis.cancellationRate.current, 5)
    expect(s.revenueSeries.reduce((a, p) => a + p.cancelled, 0)).toBe(cancelled)
  })

  it('compares with the previous period when the data has it', () => {
    expect(db.summary({ period: '13w' }).kpis.orders.previous).toBeGreaterThan(0)
    expect(db.summary({ period: '24m' }).kpis.orders.previous).toBeNull()
  })

  it('uses days for 30 days and full weeks for 13 weeks', () => {
    expect(db.summary({ period: '30d' }).revenueSeries).toHaveLength(30)
    expect(db.summary({ period: '13w' }).revenueSeries).toHaveLength(13)
  })
})

describe('customers', () => {
  it('marks calendar events on the bucket that contains them', () => {
    const year = db.summary({ period: '12m' })
    expect(year.events.map((e) => [e.key, e.bucket])).toEqual([
      ['newYear', '2026-01-01'],
      ['holidays', '2026-11-01'],
    ])
    const weeks = db.summary({ period: '13w' })
    const week = weeks.revenueSeries.find((p) => p.date <= '2026-11-01' && p.end >= '2026-11-01')!
    expect(weeks.events).toEqual([{ key: 'holidays', date: '2026-11-01', bucket: week.date }])
    expect(db.summary({ period: '24m' }).events).toHaveLength(4)
  })

  it('counts orders for every day of the last 12 months', () => {
    const { daily } = db.summary({ period: '30d' })
    expect(daily).toHaveLength(365)
    expect(daily[0].date).toBe('2025-12-01')
    expect(daily.at(-1)!.date).toBe('2026-11-30')
    expect(daily.reduce((n, d) => n + d.orders, 0)).toBe(
      data.orders.filter((o) => o.date >= '2025-12-01').length,
    )
  })

  it('aggregates orders per customer', () => {
    const top = db.listCustomers(parseCustomerQuery(new URLSearchParams())).items[0]
    const detail = db.getCustomer(top.id)!
    expect(detail.history).toHaveLength(top.orders)
    expect(detail.history[0].date).toBe(top.lastOrder)
    expect(db.getCustomer('C-9999')).toBeUndefined()
  })

  it('searches by email and filters by region', () => {
    const c = data.customers[10]
    const page = db.listCustomers(parseCustomerQuery(new URLSearchParams(`q=${c.email}&region=${c.region}`)))
    expect(page.items.map((x) => x.id)).toEqual([c.id])
  })
})

describe('summary cross-filters', () => {
  const s = db.summary({ period: '12m', region: 'eu' })
  const inPeriod = data.orders.filter((o) => o.date >= s.from && o.date <= s.to)

  it('applies the filters to the figures', () => {
    expect(s.filters).toEqual({ region: 'eu' })
    expect(s.kpis.orders.current).toBe(inPeriod.filter((o) => o.region === 'eu').length)
    expect(s.daily.reduce((sum, d) => sum + d.orders, 0)).toBe(
      data.orders.filter((o) => o.region === 'eu' && o.date >= s.daily[0].date).length,
    )
  })

  it('lets each breakdown ignore its own filter', () => {
    expect(s.revenueByRegion).toHaveLength(5)
    expect(s.channelMix.reduce((sum, c) => sum + c.orders, 0)).toBe(s.kpis.orders.current)
    const web = db.summary({ period: '12m', channel: 'web' })
    expect(web.channelMix.reduce((sum, c) => sum + c.orders, 0)).toBe(inPeriod.length)
  })
})

describe('summary drivers', () => {
  const s = db.summary({ period: '12m' })
  const change = s.kpis.revenue.current - s.kpis.revenue.previous!

  it('splits the change by region and by channel without losing any of it', () => {
    const sum = (list: { current: number; previous: number }[]) =>
      list.reduce((total, d) => total + d.current - d.previous, 0)
    expect(sum(s.drivers!.region)).toBeCloseTo(change, 0)
    expect(sum(s.drivers!.channel)).toBeCloseTo(change, 0)
  })

  it('splits the change into volume and price', () => {
    expect(s.drivers!.volume + s.drivers!.price).toBeCloseTo(change, 1)
    expect(s.drivers!.volume).toBeGreaterThan(0)
  })

  it('has no drivers without a previous period', () => {
    expect(db.summary({ period: '24m' }).drivers).toBeNull()
  })
})

describe('summary forecast', () => {
  it('forecasts the buckets after the data, with a range around each value', () => {
    const cases = [
      ['30d', 7, '2026-12-01', '2026-12-07'],
      ['13w', 4, '2026-12-01', '2026-12-28'],
      ['12m', 3, '2026-12-01', '2027-02-28'],
    ] as const
    for (const [period, length, first, last] of cases) {
      const { forecast } = db.summary({ period })
      expect(forecast).toHaveLength(length)
      expect(forecast[0].date).toBe(first)
      expect(forecast.at(-1)!.end).toBe(last)
      for (const f of forecast) expect(f.low <= f.value && f.value <= f.high).toBe(true)
    }
  })

  it('compares each bucket with the same bucket a year earlier', () => {
    const { revenueSeries } = db.summary({ period: '24m' })
    // The data starts on 2024-12-01: the first year has nothing to compare with.
    expect(revenueSeries.slice(0, 12).every((p) => p.expected === null)).toBe(true)
    expect(revenueSeries.slice(12).every((p) => p.expected! > 0)).toBe(true)
  })

  it('flags unusual buckets only from the series', () => {
    const s = db.summary({ period: '30d' })
    const dates = new Set(s.revenueSeries.map((p) => p.date))
    for (const a of s.anomalies) {
      expect(dates.has(a.date)).toBe(true)
      expect(a.change).toBeCloseTo(a.actual / a.expected - 1, 6)
    }
  })

  it('leaves the model out when there are too few orders per bucket', () => {
    const s = db.summary({ period: '30d', channel: 'mobile' })
    expect(s.thinData).toBe(true)
    expect(s.forecast).toEqual([])
    expect(s.anomalies).toEqual([])
    expect(s.revenueSeries.every((p) => p.expected === null)).toBe(true)
  })
})

describe('order list figures', () => {
  const base = { page: 1, size: 25, sort: 'date', dir: 'desc', q: '' } as const

  it('sums the whole filtered list, not just the page', () => {
    const page = db.listOrders({ ...base, region: 'eu' })
    const eu = data.orders.filter((o) => o.region === 'eu')
    const valid = eu.filter((o) => o.status !== 'cancelled')
    expect(page.stats.revenue).toBeCloseTo(
      valid.reduce((sum, o) => sum + o.total, 0),
      1,
    )
    expect(page.stats.cancellationRate).toBeCloseTo((eu.length - valid.length) / eu.length, 6)
  })

  it('counts every status and every month, whatever the status and dates chosen', () => {
    const { stats, total } = db.listOrders({
      ...base,
      status: 'cancelled',
      from: '2026-03-01',
      to: '2026-03-31',
    })
    expect(stats.byStatus.reduce((sum, s) => sum + s.orders, 0)).toBe(
      data.orders.filter((o) => o.date >= '2026-03-01' && o.date <= '2026-03-31').length,
    )
    expect(stats.byStatus.find((s) => s.status === 'cancelled')!.orders).toBe(total)
    expect(stats.byMonth).toHaveLength(24)
    expect(stats.byMonth.reduce((sum, m) => sum + m.orders, 0)).toBe(
      data.orders.filter((o) => o.status === 'cancelled').length,
    )
  })

  it('gives each order the steps its status implies, in date order and within the data', () => {
    for (const status of ['processing', 'shipped', 'delivered', 'cancelled'] as const) {
      const order = data.orders.find((o) => o.status === status)!
      const { timeline } = db.getOrder(order.id)!
      expect(timeline[0]).toEqual({ step: 'placed', date: order.date })
      expect(timeline.map((s) => s.step)).toEqual(
        {
          processing: ['placed'],
          shipped: ['placed', 'shipped'],
          delivered: ['placed', 'shipped', 'delivered'],
          cancelled: ['placed', 'cancelled'],
        }[status],
      )
      const dates = timeline.map((s) => s.date)
      expect(dates).toEqual(dates.toSorted())
      expect(dates.at(-1)! <= '2026-11-30').toBe(true)
    }
  })
})

describe('customer list figures', () => {
  const base = { page: 1, size: 25, sort: 'totalSpent', dir: 'desc', q: '' } as const

  it('sorts customers by how recently they bought', () => {
    const { stats, total } = db.listCustomers({ ...base, region: 'eu' })
    expect(stats.byActivity.reduce((sum, a) => sum + a.customers, 0)).toBe(total)
    const lapsed = db.listCustomers({ ...base, region: 'eu', activity: 'lapsed' })
    expect(lapsed.total).toBe(stats.byActivity.find((a) => a.activity === 'lapsed')!.customers)
    expect(lapsed.items.every((c) => c.lastOrder === null || c.lastOrder < '2026-06-03')).toBe(true)
  })

  it('splits revenue into tenths of customers, biggest spenders first', () => {
    const { deciles } = db.listCustomers(base).stats
    expect(deciles).toHaveLength(10)
    expect(deciles.reduce((sum, d) => sum + d, 0)).toBeCloseTo(1, 6)
    expect(deciles).toEqual(deciles.toSorted((a, b) => b - a))
  })

  it('gives a customer their spend per month and per category', () => {
    const top = db.listCustomers(base).items[0]
    const detail = db.getCustomer(top.id)!
    expect(detail.monthly).toHaveLength(24)
    expect(detail.monthly.reduce((sum, m) => sum + m.revenue, 0)).toBeCloseTo(top.totalSpent, 1)
    expect(detail.monthly.reduce((sum, m) => sum + m.orders, 0)).toBe(top.orders)
    expect(detail.categories.map((c) => c.revenue)).toEqual(
      detail.categories.map((c) => c.revenue).toSorted((a, b) => b - a),
    )
  })
})

describe('summary for any range', () => {
  const summary = (params: string) => db.summary(parseOverviewQuery(new URLSearchParams(params)))

  it('reads a custom range from the URL, in either order, over the preset', () => {
    expect(parseOverviewQuery(new URLSearchParams('period=12m&from=2026-05-31&to=2026-03-01'))).toMatchObject(
      {
        period: 'custom',
        from: '2026-03-01',
        to: '2026-05-31',
      },
    )
    expect(parseOverviewQuery(new URLSearchParams('period=12m&from=2026-03-01')).period).toBe('12m')
    expect(parseOverviewQuery(new URLSearchParams('compare=nope')).compare).toBeUndefined()
  })

  it('picks the bucket size from the length of the range', () => {
    expect(summary('from=2026-03-01&to=2026-03-20').granularity).toBe('day')
    expect(summary('from=2026-03-01&to=2026-05-31').granularity).toBe('week')
    expect(summary('from=2025-06-01&to=2026-03-31').granularity).toBe('month')
  })

  it('counts exactly the orders inside the range', () => {
    const s = summary('from=2026-03-01&to=2026-05-31')
    const inside = data.orders.filter((o) => o.date >= '2026-03-01' && o.date <= '2026-05-31')
    expect(s.kpis.orders.current).toBe(inside.length)
    expect(s.from).toBe('2026-03-01')
    expect(s.revenueSeries.at(-1)!.end).toBe('2026-05-31')
  })

  it('compares with the same span just before, whole months by months', () => {
    const s = summary('from=2026-03-01&to=2026-05-31&compare=previous')
    expect([s.previousFrom, s.previousTo]).toEqual(['2025-11-29', '2026-02-28'])
    const months = summary('from=2025-09-01&to=2026-02-28')
    expect(months.granularity).toBe('week')
    const long = summary('from=2025-12-01&to=2026-08-31')
    expect([long.previousFrom, long.previousTo]).toEqual(['2025-03-01', '2025-11-30'])
  })

  it('compares with the same weekdays a year earlier, bucket by bucket', () => {
    const s = summary('period=13w&compare=year')
    expect(s.compare).toBe('year')
    expect(s.previousFrom).toBe('2025-09-02')
    for (const p of s.revenueSeries)
      expect(p.previousDate).toBe(new Date(Date.parse(p.date) - 364 * 864e5).toISOString().slice(0, 10))
    const sum = s.revenueSeries.reduce((a, p) => a + p.previous!, 0)
    expect(sum).toBeCloseTo(s.kpis.revenue.previous!, 0)
  })

  it('compares calendar months a year earlier', () => {
    const s = summary('from=2026-01-01&to=2026-11-30&compare=year')
    expect([s.previousFrom, s.previousTo]).toEqual(['2025-01-01', '2025-11-30'])
    expect(s.revenueSeries[1].previousDate).toBe('2025-02-01')
  })

  it('forecasts only from the end of the data, and clamps dates to it', () => {
    expect(summary('from=2026-03-01&to=2026-05-31').forecast).toEqual([])
    expect(summary('from=2026-03-01&to=2026-11-30').forecast.length).toBeGreaterThan(0)
    const clamped = summary('from=2020-01-01&to=2030-01-01')
    expect([clamped.from, clamped.to]).toEqual(['2024-12-01', '2026-11-30'])
    expect(clamped.previousFrom).toBeNull()
  })

  it('ignores days that do not exist and ranges outside the data', () => {
    expect(parseOverviewQuery(new URLSearchParams('from=2026-02-31&to=2026-03-05')).period).toBe('13w')
    expect(summary('from=2030-01-01&to=2030-02-01')).toMatchObject({ period: '13w', to: '2026-11-30' })
  })

  it('has no bridge when the earlier period sold nothing', () => {
    const s = summary('from=2026-02-10&to=2026-02-10&region=mea&channel=marketplace')
    expect(s.kpis.revenue.previous).toBe(0)
    expect(s.drivers).toBeNull()
  })
})
