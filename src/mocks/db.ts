import type { CustomerQuery, OrderQuery } from '../api/query'
import { CHANNELS, EVENTS, ORDER_STATUSES } from '../api/types'
import type {
  CustomerDetail,
  DayActivity,
  EventKey,
  CustomerRow,
  Granularity,
  Kpi,
  Order,
  OrderRow,
  OrderStatus,
  Page,
  Period,
  Region,
  SeriesPoint,
  SortDir,
  Summary,
} from '../api/types'
import { toCsv } from '../lib/csv'
import { addDays, addMonths, daysBetween } from '../lib/dates'
import { DATA_END, DATA_START, money, type Dataset } from './generate'

/** In-memory "database": what a real API would do with SQL, done with arrays. */
export type Db = ReturnType<typeof createDb>

const PERIOD_START: Record<Period, string> = {
  '30d': addDays(DATA_END, -29),
  '13w': addDays(DATA_END, -90), // 13 full weeks, so no partial bucket at the end
  '12m': addDays(addMonths(DATA_END, -12), 1),
  '24m': addDays(addMonths(DATA_END, -24), 1),
}

const GRANULARITY: Record<Period, Granularity> = {
  '30d': 'day',
  '13w': 'week',
  '12m': 'month',
  '24m': 'month',
}

const toRow = ({ items, ...order }: Order): OrderRow => ({ ...order, itemCount: items.length })

function compare<T>(key: keyof T, dir: SortDir, tieBreak: keyof T) {
  const sign = dir === 'asc' ? 1 : -1
  return (a: T, b: T): number => {
    const x = a[key] ?? ''
    const y = b[key] ?? ''
    if (x < y) return -sign
    if (x > y) return sign
    return a[tieBreak] < b[tieBreak] ? -1 : 1
  }
}

function paginate<T>(rows: T[], page: number, size: number): Page<T> {
  const last = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(page, last)
  return { items: rows.slice((current - 1) * size, current * size), total: rows.length, page: current, size }
}

const matches = (needle: string, ...fields: string[]) =>
  !needle || fields.some((field) => field.toLowerCase().includes(needle))

function kpis(orders: Order[]) {
  const valid = orders.filter((o) => o.status !== 'cancelled')
  const revenue = money(valid.reduce((sum, o) => sum + o.total, 0))
  return {
    revenue,
    orders: orders.length,
    avgOrderValue: valid.length ? money(revenue / valid.length) : 0,
    cancellationRate: orders.length ? (orders.length - valid.length) / orders.length : 0,
  }
}

/** Time buckets from `start` to `end`: days, 7-day weeks counted from `start`, or calendar months. */
/** Calendar moments the generator models: holiday season (Nov–Dec, +35–45%) and the January slowdown. */
const EVENT_MONTH: Record<EventKey, string> = { holidays: '11', newYear: '01' }

function buckets(start: string, end: string, granularity: Granularity) {
  const keyOf = (date: string) =>
    granularity === 'day'
      ? date
      : granularity === 'week'
        ? addDays(start, Math.floor(daysBetween(start, date) / 7) * 7)
        : `${date.slice(0, 7)}-01`
  const byKey = new Map<string, Omit<SeriesPoint, 'previous' | 'previousDate'>>()
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const key = keyOf(date)
    const point = byKey.get(key)
    if (point) point.end = date
    else byKey.set(key, { date: key < start ? start : key, end: date, revenue: 0, orders: 0, cancelled: 0 })
  }
  return { points: [...byKey.values()], at: (date: string) => byKey.get(keyOf(date))! }
}

export function createDb({ orders, customers, products: catalog }: Dataset) {
  const productById = new Map(catalog.map((p) => [p.id, p]))
  const orderById = new Map(orders.map((o) => [o.id, o]))
  const ordersByCustomer = Map.groupBy(orders, (o) => o.customerId)
  const customerRows: CustomerRow[] = customers.map((customer) => {
    const history = ordersByCustomer.get(customer.id) ?? []
    return {
      ...customer,
      orders: history.length,
      totalSpent: kpis(history).revenue,
      lastOrder: history.at(-1)?.date ?? null,
    }
  })
  const customerById = new Map(customerRows.map((c) => [c.id, c]))
  const between = (from: string, to: string) => orders.filter((o) => o.date >= from && o.date <= to)

  const dailyFrom = addDays(DATA_END, -364)
  const dailyByDate = new Map<string, DayActivity>()
  for (let date = dailyFrom; date <= DATA_END; date = addDays(date, 1))
    dailyByDate.set(date, { date, orders: 0, revenue: 0 })
  for (const order of between(dailyFrom, DATA_END)) {
    const day = dailyByDate.get(order.date)!
    day.orders++
    if (order.status !== 'cancelled') day.revenue += order.total
  }
  const daily = [...dailyByDate.values()].map((d) => ({ ...d, revenue: money(d.revenue) }))

  function filterOrders(query: OrderQuery): Order[] {
    const needle = query.q.toLowerCase()
    return orders
      .filter(
        (o) =>
          (!query.status || o.status === query.status) &&
          (!query.region || o.region === query.region) &&
          (!query.from || o.date >= query.from) &&
          (!query.to || o.date <= query.to) &&
          matches(needle, o.id, o.customerName),
      )
      .sort(compare(query.sort, query.dir, 'id'))
  }

  return {
    summary(period: Period): Summary {
      const from = PERIOD_START[period]
      const to = DATA_END
      const length = daysBetween(from, to) + 1
      const previousFrom = addDays(from, -length)
      const hasPrevious = previousFrom >= DATA_START
      const previousTo = addDays(from, -1)
      const current = between(from, to)
      const previous = hasPrevious ? between(previousFrom, previousTo) : []
      const now = kpis(current)
      const before = hasPrevious ? kpis(previous) : null
      const kpi = (key: keyof typeof now): Kpi => ({ current: now[key], previous: before?.[key] ?? null })

      const granularity = GRANULARITY[period]
      const series = buckets(from, to, granularity)
      const previousSeries = hasPrevious ? buckets(previousFrom, previousTo, granularity) : null
      const regions = new Map<Region, { region: Region; revenue: number; orders: number }>()
      const products = new Map<string, Summary['topProducts'][number]>()
      const statuses = new Map<OrderStatus, number>(ORDER_STATUSES.map((status) => [status, 0]))
      const channels = new Map(CHANNELS.map((channel) => [channel, { channel, orders: 0, revenue: 0 }]))

      for (const order of previous) {
        if (order.status !== 'cancelled') previousSeries!.at(order.date).revenue += order.total
      }
      for (const order of current) {
        const point = series.at(order.date)
        point.orders++
        statuses.set(order.status, statuses.get(order.status)! + 1)
        const channel = channels.get(order.channel)!
        channel.orders++
        if (order.status === 'cancelled') {
          point.cancelled++
          continue
        }
        point.revenue += order.total
        channel.revenue += order.total
        const region = regions.get(order.region) ?? { region: order.region, revenue: 0, orders: 0 }
        region.revenue += order.total
        region.orders++
        regions.set(order.region, region)
        for (const item of order.items) {
          const product = products.get(item.productId) ?? {
            productId: item.productId,
            name: item.productName,
            category: productById.get(item.productId)!.category,
            revenue: 0,
            units: 0,
          }
          product.revenue += item.quantity * item.unitPrice
          product.units += item.quantity
          products.set(item.productId, product)
        }
      }

      const earlier = previousSeries?.points ?? []
      return {
        period,
        from,
        to,
        granularity,
        previousFrom: hasPrevious ? previousFrom : null,
        previousTo: hasPrevious ? previousTo : null,
        kpis: {
          revenue: kpi('revenue'),
          orders: kpi('orders'),
          avgOrderValue: kpi('avgOrderValue'),
          cancellationRate: kpi('cancellationRate'),
        },
        revenueSeries: series.points.map((p, i) => ({
          ...p,
          revenue: money(p.revenue),
          previous: earlier[i] ? money(earlier[i].revenue) : null,
          previousDate: earlier[i]?.date ?? null,
        })),
        statusMix: [...statuses].map(([status, orders]) => ({ status, orders })),
        channelMix: [...channels.values()].map((c) => ({ ...c, revenue: money(c.revenue) })),
        revenueByRegion: [...regions.values()]
          .map((r) => ({ ...r, revenue: money(r.revenue) }))
          .sort((a, b) => b.revenue - a.revenue),
        topProducts: [...products.values()]
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, 5)
          .map((p) => ({ ...p, revenue: money(p.revenue) })),
        events: EVENTS.flatMap((key) =>
          Array.from(
            { length: Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1 },
            (_, i) => Number(from.slice(0, 4)) + i,
          )
            .map((year) => `${year}-${EVENT_MONTH[key]}-01`)
            .filter((date) => date >= from && date <= to)
            .map((date) => ({ key, date, bucket: series.at(date).date })),
        ).sort((a, b) => a.date.localeCompare(b.date)),
        daily,
      }
    },

    listOrders: (query: OrderQuery): Page<OrderRow> =>
      paginate(filterOrders(query).map(toRow), query.page, query.size),

    exportOrders: (query: OrderQuery): string =>
      toCsv(
        ['id', 'date', 'customer', 'region', 'channel', 'status', 'items', 'total'],
        filterOrders(query).map((o) => [
          o.id,
          o.date,
          o.customerName,
          o.region,
          o.channel,
          o.status,
          o.items.length,
          o.total.toFixed(2),
        ]),
      ),

    getOrder: (id: string): Order | undefined => orderById.get(id),

    listCustomers(query: CustomerQuery): Page<CustomerRow> {
      const needle = query.q.toLowerCase()
      const rows = customerRows
        .filter((c) => (!query.region || c.region === query.region) && matches(needle, c.name, c.email))
        .sort(compare(query.sort, query.dir, 'id'))
      return paginate(rows, query.page, query.size)
    },

    getCustomer(id: string): CustomerDetail | undefined {
      const customer = customerById.get(id)
      if (!customer) return undefined
      const history = (ordersByCustomer.get(id) ?? []).map(toRow).reverse()
      const valid = history.filter((o) => o.status !== 'cancelled').length
      return { ...customer, avgOrderValue: valid ? money(customer.totalSpent / valid) : 0, history }
    },
  }
}
