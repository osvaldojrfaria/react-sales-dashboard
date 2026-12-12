import { describe, expect, it } from 'vitest'
import { parseCustomerQuery, parseOrderQuery } from '../api/query'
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
    const s = db.summary('12m')
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
    expect(sum(s.revenueSeries.map((p) => p.revenue))).toBeCloseTo(s.kpis.revenue.current, 0)
    expect(sum(s.revenueByRegion.map((r) => r.revenue))).toBeCloseTo(s.kpis.revenue.current, 0)
    expect(s.revenueSeries).toHaveLength(12)
    expect(s.granularity).toBe('month')
    expect(s.topProducts).toHaveLength(5)
  })

  it('aligns the previous period bucket by bucket', () => {
    const s = db.summary('13w')
    expect(s.previousTo).toBe('2026-08-31')
    expect(s.revenueSeries.every((p) => p.previous !== null && p.previousDate! < s.from)).toBe(true)
    const sum = s.revenueSeries.reduce((a, p) => a + p.previous!, 0)
    expect(sum).toBeCloseTo(s.kpis.revenue.previous!, 0)
    expect(db.summary('24m').revenueSeries.every((p) => p.previous === null)).toBe(true)
  })

  it('splits orders by status and channel', () => {
    const s = db.summary('12m')
    const byStatus = s.statusMix.reduce((a, x) => a + x.orders, 0)
    expect(byStatus).toBe(s.kpis.orders.current)
    expect(s.channelMix.reduce((a, x) => a + x.orders, 0)).toBe(byStatus)
    const cancelled = s.statusMix.find((x) => x.status === 'cancelled')!.orders
    expect(cancelled / byStatus).toBeCloseTo(s.kpis.cancellationRate.current, 5)
    expect(s.revenueSeries.reduce((a, p) => a + p.cancelled, 0)).toBe(cancelled)
  })

  it('compares with the previous period when the data has it', () => {
    expect(db.summary('13w').kpis.orders.previous).toBeGreaterThan(0)
    expect(db.summary('24m').kpis.orders.previous).toBeNull()
  })

  it('uses days for 30 days and full weeks for 13 weeks', () => {
    expect(db.summary('30d').revenueSeries).toHaveLength(30)
    expect(db.summary('13w').revenueSeries).toHaveLength(13)
  })
})

describe('customers', () => {
  it('marks calendar events on the bucket that contains them', () => {
    const year = db.summary('12m')
    expect(year.events.map((e) => [e.key, e.bucket])).toEqual([
      ['newYear', '2026-01-01'],
      ['holidays', '2026-11-01'],
    ])
    const weeks = db.summary('13w')
    const week = weeks.revenueSeries.find((p) => p.date <= '2026-11-01' && p.end >= '2026-11-01')!
    expect(weeks.events).toEqual([{ key: 'holidays', date: '2026-11-01', bucket: week.date }])
    expect(db.summary('24m').events).toHaveLength(4)
  })

  it('counts orders for every day of the last 12 months', () => {
    const { daily } = db.summary('30d')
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
