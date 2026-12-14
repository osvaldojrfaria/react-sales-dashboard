import { DEFAULT_PERIOD, type CustomerQuery, type OrderQuery, type OverviewQuery } from '../api/query'
import { ACTIVITIES, CHANNELS, EVENTS, ORDER_STATUSES, REGIONS } from '../api/types'
import type {
  Activity,
  Anomaly,
  Category,
  Compare,
  CustomerPage,
  OrderDetail,
  OrderPage,
  OrderStats,
  OrderStep,
  CustomerDetail,
  Driver,
  ForecastPoint,
  OverviewFilters,
  DayActivity,
  EventKey,
  CustomerRow,
  Granularity,
  Kpi,
  Order,
  OrderRow,
  OrderStatus,
  Page,
  SeriesPoint,
  SortDir,
  Summary,
} from '../api/types'
import { PERIOD_START } from '../api/meta'
import { toCsv } from '../lib/csv'
import { addDays, addMonths, daysBetween } from '../lib/dates'
import { DATA_END, DATA_START, money, type Dataset } from './generate'

/** In-memory "database": what a real API would do with SQL, done with arrays. */
export type Db = ReturnType<typeof createDb>

/** Bucket size by length of the range: days up to ~6 weeks, weeks up to ~6 months, then months. */
const granularityFor = (days: number): Granularity => (days <= 45 ? 'day' : days <= 190 ? 'week' : 'month')

const clampDate = (date: string) => (date < DATA_START ? DATA_START : date > DATA_END ? DATA_END : date)

/**
 * Moves a bucket to the period it is compared with. A year back is 12 calendar months for months
 * and 52 weeks for days and weeks, so Mondays meet Mondays. The previous period is the same span
 * just before: whole months shift by months, anything else by its length in days.
 */
function comparisonShift(from: string, to: string, granularity: Granularity, compare: Compare) {
  const byMonths = (months: number) => (date: string, end: string) => ({
    date: addMonths(date, months),
    end: addDays(addMonths(addDays(end, 1), months), -1),
  })
  const byDays = (days: number) => (date: string, end: string) => ({
    date: addDays(date, days),
    end: addDays(end, days),
  })
  if (compare === 'year') return granularity === 'month' ? byMonths(-12) : byDays(-364)
  if (granularity === 'month' && from.endsWith('-01') && addDays(to, 1).endsWith('-01')) {
    const months =
      (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
      Number(to.slice(5, 7)) -
      Number(from.slice(5, 7)) +
      1
    return byMonths(-months)
  }
  return byDays(-(daysBetween(from, to) + 1))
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
  const byKey = new Map<string, Omit<SeriesPoint, 'previous' | 'previousDate' | 'expected'>>()
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const key = keyOf(date)
    const point = byKey.get(key)
    if (point) point.end = date
    else byKey.set(key, { date: key < start ? start : key, end: date, revenue: 0, orders: 0, cancelled: 0 })
  }
  return { points: [...byKey.values()], at: (date: string) => byKey.get(keyOf(date))! }
}

const matchesFilters = (o: Order, f: OverviewFilters) =>
  (!f.region || o.region === f.region) && (!f.channel || o.channel === f.channel)

/** Every day of the last 12 months of data, for the calendar heatmap. */
function dailyActivity(list: Order[]): DayActivity[] {
  const first = addDays(DATA_END, -364)
  const byDate = new Map<string, DayActivity>()
  for (let date = first; date <= DATA_END; date = addDays(date, 1))
    byDate.set(date, { date, orders: 0, revenue: 0 })
  for (const order of list) {
    const day = byDate.get(order.date)
    if (!day) continue
    day.orders++
    if (order.status !== 'cancelled') day.revenue += order.total
  }
  return [...byDate.values()].map((d) => ({ ...d, revenue: money(d.revenue) }))
}

/** Revenue between two dates in O(1), from running totals per day. Null outside the data. */
function revenueIndex(list: Order[]) {
  const days = daysBetween(DATA_START, DATA_END) + 1
  const running = new Float64Array(days + 1)
  for (const order of list) {
    if (order.status !== 'cancelled') running[daysBetween(DATA_START, order.date) + 1] += order.total
  }
  for (let i = 1; i <= days; i++) running[i] += running[i - 1]
  return (from: string, to: string): number | null =>
    from < DATA_START || to > DATA_END
      ? null
      : running[daysBetween(DATA_START, to) + 1] - running[daysBetween(DATA_START, from)]
}

/** Buckets forecast past the end of the data, per granularity. */
const HORIZON: Record<Granularity, number> = { day: 7, week: 4, month: 3 }
/** z for a two-sided 80% range. */
const Z80 = 1.2816
/** Below this many orders per bucket the noise drowns the signal: no forecast, no anomalies. */
export const MIN_ORDERS_PER_BUCKET = 8
/** Modified z-score above which a bucket is flagged as unusual. */
const ANOMALY_Z = 3
const median = (values: number[]) => {
  const sorted = values.toSorted((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Seasonal naive model with growth: a bucket is expected to bring what the same bucket
 * brought a year earlier (same calendar month, or 52 weeks back to keep the weekday),
 * times the growth rate. The spread of past errors gives the anomalies and the forecast range.
 */
function seasonalModel(
  points: { date: string; end: string; revenue: number }[],
  granularity: Granularity,
  revenueIn: (from: string, to: string) => number | null,
) {
  // Single days are noisy: a day is compared with the mean of the same weekday over 5 weeks a year earlier.
  const sameWeekdays = (date: string) => {
    const days = [-14, -7, 0, 7, 14].map((offset) =>
      revenueIn(addDays(date, offset - 364), addDays(date, offset - 364)),
    )
    return days.every((d) => d !== null) ? days.reduce<number>((sum, d) => sum + d!, 0) / days.length : null
  }
  const yearAgo = (date: string, end: string) =>
    granularity === 'month'
      ? revenueIn(addMonths(date, -12), addDays(addMonths(addDays(end, 1), -12), -1))
      : granularity === 'day'
        ? sameWeekdays(date)
        : revenueIn(addDays(date, -364), addDays(end, -364))
  const base = points.map((p) => yearAgo(p.date, p.end))
  const fitted = points.filter((_, i) => base[i])
  const growth =
    fitted.reduce((sum, p) => sum + p.revenue, 0) / base.reduce<number>((sum, b) => sum + (b ?? 0), 0)
  const expected = base.map((b) => (b && Number.isFinite(growth) ? money(b * growth) : null))
  const errors = points.flatMap((p, i) => (expected[i] ? [p.revenue / expected[i] - 1] : []))
  const mean = errors.reduce((sum, e) => sum + e, 0) / errors.length
  // Anomalies use the modified z-score (median and MAD): one wild bucket cannot hide the others.
  const center = errors.length ? median(errors) : 0
  const mad = errors.length ? median(errors.map((e) => Math.abs(e - center))) : 0
  const spread = Math.sqrt(errors.reduce((sum, e) => sum + (e - mean) ** 2, 0) / (errors.length - 1))

  // The forecast grows from the last 13 weeks, the most recent trend.
  const recent = revenueIn(addDays(DATA_END, -90), DATA_END)
  const recentBase = revenueIn(addDays(DATA_END, -454), addDays(DATA_END, -364))
  const trend = recent && recentBase ? recent / recentBase : null
  const forecast: ForecastPoint[] = []
  if (trend && errors.length >= 3) {
    let date = addDays(DATA_END, 1)
    for (let h = 1; h <= HORIZON[granularity]; h++) {
      const end =
        granularity === 'month'
          ? addDays(addMonths(date, 1), -1)
          : addDays(date, granularity === 'week' ? 6 : 0)
      const value = (yearAgo(date, end) ?? 0) * trend
      // Each bucket has its own base from a year earlier, so errors do not pile up like a random walk;
      // the range widens a little with the horizon for the uncertainty in the trend.
      const margin = Z80 * spread * Math.sqrt(1 + (h - 1) / HORIZON[granularity])
      forecast.push({
        date,
        end,
        value: money(value),
        low: money(Math.max(0, value * (1 - margin))),
        high: money(value * (1 + margin)),
      })
      date = addDays(end, 1)
    }
  }

  return {
    expected,
    forecast,
    anomalies: (series: { date: string; revenue: number }[]): Anomaly[] =>
      errors.length < 6
        ? []
        : series.flatMap((p, i) => {
            const e = expected[i]
            if (!e) return []
            const change = p.revenue / e - 1
            return mad && Math.abs((0.6745 * (change - center)) / mad) >= ANOMALY_Z
              ? [{ date: p.date, actual: p.revenue, expected: e, change }]
              : []
          }),
  }
}

/** Active: bought in the last 90 days. At risk: 91–180 days. Lapsed: longer, or never. */
function activityOf(lastOrder: string | null): Activity {
  const days = lastOrder ? daysBetween(lastOrder, DATA_END) : Infinity
  return days <= 90 ? 'active' : days <= 180 ? 'atRisk' : 'lapsed'
}

/**
 * The steps an order went through. Shipping and delivery dates are derived from the order id,
 * so they never change between visits, and stay within the age the status implies.
 */
function timelineOf(order: Order): OrderStep[] {
  const seed = [...order.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  const at = (days: number) => {
    const date = addDays(order.date, days)
    return date > DATA_END ? DATA_END : date
  }
  const steps: OrderStep[] = [{ step: 'placed', date: order.date }]
  if (order.status === 'cancelled') return [...steps, { step: 'cancelled', date: at(seed % 2) }]
  const shipped = 1 + (seed % 2)
  if (order.status !== 'processing') steps.push({ step: 'shipped', date: at(shipped) })
  if (order.status === 'delivered') steps.push({ step: 'delivered', date: at(shipped + 2 + (seed % 3)) })
  return steps
}

export function createDb({ orders, customers, products: catalog }: Dataset) {
  const productById = new Map(catalog.map((p) => [p.id, p]))
  const orderById = new Map(orders.map((o) => [o.id, o]))
  const ordersByCustomer = Map.groupBy(orders, (o) => o.customerId)
  const customerRows: CustomerRow[] = customers.map((customer) => {
    const history = ordersByCustomer.get(customer.id) ?? []
    const lastOrder = history.at(-1)?.date ?? null
    return {
      ...customer,
      orders: history.length,
      totalSpent: kpis(history).revenue,
      lastOrder,
      activity: activityOf(lastOrder),
    }
  })
  const customerById = new Map(customerRows.map((c) => [c.id, c]))

  /** Whether an order passes the list filters; `skip` leaves one filter out (for its own breakdown). */
  function matchOrder(o: Order, query: OrderQuery, needle: string, skip?: 'status' | 'dates') {
    return (
      (skip === 'status' || !query.status || o.status === query.status) &&
      (!query.region || o.region === query.region) &&
      (!query.channel || o.channel === query.channel) &&
      (skip === 'dates' || ((!query.from || o.date >= query.from) && (!query.to || o.date <= query.to))) &&
      matches(needle, o.id, o.customerName)
    )
  }

  function filterOrders(query: OrderQuery): Order[] {
    const needle = query.q.toLowerCase()
    return orders.filter((o) => matchOrder(o, query, needle)).sort(compare(query.sort, query.dir, 'id'))
  }

  function orderStats(query: OrderQuery, list: Order[]): OrderStats {
    const needle = query.q.toLowerCase()
    const totals = kpis(list)
    const statuses = new Map<OrderStatus, number>(ORDER_STATUSES.map((status) => [status, 0]))
    const months = new Map<string, { month: string; orders: number; revenue: number }>()
    for (let month = `${DATA_START.slice(0, 7)}-01`; month <= DATA_END; month = addMonths(month, 1))
      months.set(month.slice(0, 7), { month, orders: 0, revenue: 0 })
    for (const o of orders) {
      if (matchOrder(o, query, needle, 'status')) statuses.set(o.status, statuses.get(o.status)! + 1)
      if (matchOrder(o, query, needle, 'dates')) {
        const month = months.get(o.date.slice(0, 7))!
        month.orders++
        if (o.status !== 'cancelled') month.revenue += o.total
      }
    }
    return {
      revenue: totals.revenue,
      avgOrderValue: totals.avgOrderValue,
      cancellationRate: totals.cancellationRate,
      byStatus: [...statuses].map(([status, count]) => ({ status, orders: count })),
      byMonth: [...months.values()].map((m) => ({ ...m, revenue: money(m.revenue) })),
    }
  }

  return {
    summary({ period, region, channel, compare = 'previous', ...range }: OverviewQuery): Summary {
      const filters: OverviewFilters = { ...(region && { region }), ...(channel && { channel }) }
      const scoped = orders.filter((o) => matchesFilters(o, filters))
      // A range wholly outside the data falls back to the default period.
      const custom =
        period === 'custom' && range.from && range.to && range.from <= DATA_END && range.to >= DATA_START
      const preset = period === 'custom' ? DEFAULT_PERIOD : period
      const from = custom ? clampDate(range.from!) : PERIOD_START[preset]
      const to = custom ? clampDate(range.to!) : DATA_END
      const granularity = granularityFor(daysBetween(from, to) + 1)
      const shift = comparisonShift(from, to, granularity, compare)
      const { date: previousFrom, end: previousTo } = shift(from, to)
      const hasPrevious = previousFrom >= DATA_START
      const between = (list: Order[], start: string, end: string) =>
        list.filter((o) => o.date >= start && o.date <= end)
      const current = between(scoped, from, to)
      const previous = hasPrevious ? between(scoped, previousFrom, previousTo) : []
      const now = kpis(current)
      const before = hasPrevious ? kpis(previous) : null
      const kpi = (key: keyof typeof now): Kpi => ({ current: now[key], previous: before?.[key] ?? null })

      const series = buckets(from, to, granularity)
      const revenueIn = revenueIndex(scoped)
      const products = new Map<string, Summary['topProducts'][number]>()
      const statuses = new Map<OrderStatus, number>(ORDER_STATUSES.map((status) => [status, 0]))

      for (const order of current) {
        const point = series.at(order.date)
        point.orders++
        statuses.set(order.status, statuses.get(order.status)! + 1)
        if (order.status === 'cancelled') {
          point.cancelled++
          continue
        }
        point.revenue += order.total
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

      // Each breakdown ignores the filter on its own dimension, so it still offers every option.
      const regionOrders = between(
        orders.filter((o) => matchesFilters(o, { channel })),
        from,
        to,
      )
      const channelOrders = between(
        orders.filter((o) => matchesFilters(o, { region })),
        from,
        to,
      )
      const revenueBy = <K extends string>(list: Order[], keys: readonly K[], keyOf: (o: Order) => K) => {
        const totals = new Map(keys.map((key) => [key, { revenue: 0, orders: 0 }]))
        for (const order of list) {
          const total = totals.get(keyOf(order))!
          total.orders++
          if (order.status !== 'cancelled') total.revenue += order.total
        }
        return keys.map((key) => ({
          key,
          revenue: money(totals.get(key)!.revenue),
          orders: totals.get(key)!.orders,
        }))
      }
      const driversBy = <K extends string>(keys: readonly K[], keyOf: (o: Order) => K): Driver<K>[] => {
        const after = revenueBy(current, keys, keyOf)
        const earlier = revenueBy(previous, keys, keyOf)
        return keys.map((key, i) => ({ key, current: after[i].revenue, previous: earlier[i].revenue }))
      }

      const thinData = current.length / series.points.length < MIN_ORDERS_PER_BUCKET
      const model = thinData
        ? { expected: series.points.map(() => null), forecast: [], anomalies: () => [] }
        : seasonalModel(series.points, granularity, revenueIn)
      // Each bucket meets the same bucket of the comparison period, read from the running totals.
      const revenueSeries = series.points.map((p, i) => {
        const before = shift(p.date, p.end)
        const value = hasPrevious ? revenueIn(before.date, before.end) : null
        return {
          ...p,
          revenue: money(p.revenue),
          previous: value === null ? null : money(value),
          previousDate: value === null ? null : before.date,
          expected: model.expected[i],
        }
      })
      const validNow = current.length - Math.round(now.cancellationRate * current.length)
      const validBefore = previous.length - Math.round((before?.cancellationRate ?? 0) * previous.length)
      const volume =
        before && validBefore ? money((validNow - validBefore) * (before.revenue / validBefore)) : 0

      return {
        period: custom ? 'custom' : preset,
        compare,
        from,
        to,
        granularity,
        filters,
        previousFrom: hasPrevious ? previousFrom : null,
        previousTo: hasPrevious ? previousTo : null,
        kpis: {
          revenue: kpi('revenue'),
          orders: kpi('orders'),
          avgOrderValue: kpi('avgOrderValue'),
          cancellationRate: kpi('cancellationRate'),
        },
        revenueSeries,
        statusMix: [...statuses].map(([status, orders]) => ({ status, orders })),
        channelMix: revenueBy(channelOrders, CHANNELS, (o) => o.channel).map(({ key, ...rest }) => ({
          channel: key,
          ...rest,
        })),
        revenueByRegion: revenueBy(regionOrders, REGIONS, (o) => o.region)
          .filter((r) => r.orders > 0)
          .map(({ key, ...rest }) => ({ region: key, ...rest }))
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
        daily: dailyActivity(scoped),
        // A bridge needs revenue to start from.
        drivers: before?.revenue
          ? {
              region: driversBy(REGIONS, (o) => o.region),
              channel: driversBy(CHANNELS, (o) => o.channel),
              volume,
              price: money(now.revenue - before.revenue - volume),
            }
          : null,
        thinData,
        // A forecast only makes sense from the end of the data, not from the middle of the past.
        forecast: to === DATA_END ? model.forecast : [],
        anomalies: model.anomalies(revenueSeries),
      }
    },

    listOrders(query: OrderQuery): OrderPage {
      const list = filterOrders(query)
      return { ...paginate(list.map(toRow), query.page, query.size), stats: orderStats(query, list) }
    },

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

    getOrder(id: string): OrderDetail | undefined {
      const order = orderById.get(id)
      return (
        order && {
          ...order,
          items: order.items.map((item) => ({
            ...item,
            category: productById.get(item.productId)!.category,
          })),
          timeline: timelineOf(order),
        }
      )
    },

    listCustomers(query: CustomerQuery): CustomerPage {
      const needle = query.q.toLowerCase()
      const base = customerRows.filter(
        (c) =>
          (!query.region || c.region === query.region) &&
          (!query.segment || c.segment === query.segment) &&
          matches(needle, c.name, c.email),
      )
      const rows = base
        .filter((c) => !query.activity || c.activity === query.activity)
        .sort(compare(query.sort, query.dir, 'id'))
      const revenue = rows.reduce((sum, c) => sum + c.totalSpent, 0)
      // Spend per tenth of the customers, biggest spenders first: how concentrated revenue is.
      const bySpend = rows.map((c) => c.totalSpent).toSorted((a, b) => b - a)
      const deciles = Array.from({ length: 10 }, (_, i) => {
        const slice = bySpend.slice(
          Math.floor((i * bySpend.length) / 10),
          Math.floor(((i + 1) * bySpend.length) / 10),
        )
        return revenue ? slice.reduce((sum, v) => sum + v, 0) / revenue : 0
      })
      return {
        ...paginate(rows, query.page, query.size),
        stats: {
          revenue: money(revenue),
          avgLifetimeValue: rows.length ? money(revenue / rows.length) : 0,
          deciles,
          byActivity: ACTIVITIES.map((activity) => ({
            activity,
            customers: base.filter((c) => c.activity === activity).length,
          })),
        },
      }
    },

    getCustomer(id: string): CustomerDetail | undefined {
      const customer = customerById.get(id)
      if (!customer) return undefined
      const placed = ordersByCustomer.get(id) ?? []
      const history = placed.map(toRow).reverse()
      const valid = history.filter((o) => o.status !== 'cancelled').length
      const months = new Map<string, { month: string; revenue: number; orders: number }>()
      for (let month = `${DATA_START.slice(0, 7)}-01`; month <= DATA_END; month = addMonths(month, 1))
        months.set(month.slice(0, 7), { month, revenue: 0, orders: 0 })
      const categories = new Map<Category, number>()
      for (const order of placed) {
        const month = months.get(order.date.slice(0, 7))!
        month.orders++
        if (order.status === 'cancelled') continue
        month.revenue += order.total
        for (const item of order.items) {
          const category = productById.get(item.productId)!.category
          categories.set(category, (categories.get(category) ?? 0) + item.quantity * item.unitPrice)
        }
      }
      return {
        ...customer,
        avgOrderValue: valid ? money(customer.totalSpent / valid) : 0,
        history,
        monthly: [...months.values()].map((m) => ({ ...m, revenue: money(m.revenue) })),
        categories: [...categories]
          .map(([category, revenue]) => ({ category, revenue: money(revenue) }))
          .sort((a, b) => b.revenue - a.revenue),
      }
    },
  }
}
