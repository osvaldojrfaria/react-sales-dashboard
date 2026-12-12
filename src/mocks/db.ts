import type { CustomerQuery, OrderQuery } from '../api/query'
import type {
  CustomerDetail,
  CustomerRow,
  Granularity,
  Kpi,
  Order,
  OrderRow,
  Page,
  Period,
  Region,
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
      const current = between(from, to)
      const previous = previousFrom >= DATA_START ? kpis(between(previousFrom, addDays(from, -1))) : null
      const now = kpis(current)
      const kpi = (key: keyof typeof now): Kpi => ({ current: now[key], previous: previous?.[key] ?? null })

      const granularity = GRANULARITY[period]
      const bucketOf = (date: string) =>
        granularity === 'day'
          ? date
          : granularity === 'week'
            ? addDays(from, Math.floor(daysBetween(from, date) / 7) * 7)
            : `${date.slice(0, 7)}-01`
      const series = new Map<string, { date: string; revenue: number; orders: number }>()
      for (let date = from; date <= to; date = addDays(date, 1)) {
        const key = bucketOf(date)
        if (!series.has(key)) series.set(key, { date: key, revenue: 0, orders: 0 })
      }
      const regions = new Map<Region, { region: Region; revenue: number; orders: number }>()
      const products = new Map<string, Summary['topProducts'][number]>()

      for (const order of current) {
        if (order.status === 'cancelled') continue
        const point = series.get(bucketOf(order.date))!
        point.revenue += order.total
        point.orders++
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

      return {
        period,
        from,
        to,
        granularity,
        kpis: {
          revenue: kpi('revenue'),
          orders: kpi('orders'),
          avgOrderValue: kpi('avgOrderValue'),
          cancellationRate: kpi('cancellationRate'),
        },
        revenueSeries: [...series.values()].map((p) => ({ ...p, revenue: money(p.revenue) })),
        revenueByRegion: [...regions.values()]
          .map((r) => ({ ...r, revenue: money(r.revenue) }))
          .sort((a, b) => b.revenue - a.revenue),
        topProducts: [...products.values()]
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, 5)
          .map((p) => ({ ...p, revenue: money(p.revenue) })),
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
