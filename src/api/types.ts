export const REGIONS = ['na', 'eu', 'latam', 'apac', 'mea'] as const
export type Region = (typeof REGIONS)[number]

export const ORDER_STATUSES = ['processing', 'shipped', 'delivered', 'cancelled'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const CHANNELS = ['web', 'mobile', 'marketplace'] as const
export type Channel = (typeof CHANNELS)[number]

export const CATEGORIES = ['electronics', 'home', 'office', 'outdoor', 'apparel'] as const
export type Category = (typeof CATEGORIES)[number]

export type Segment = 'consumer' | 'business'
export type SortDir = 'asc' | 'desc'

export const PERIODS = ['30d', '13w', '12m', '24m'] as const
export type Period = (typeof PERIODS)[number]

export interface Product {
  id: string
  name: string
  category: Category
  price: number
}

export interface Customer {
  id: string
  name: string
  email: string
  region: Region
  segment: Segment
  since: string
}

export interface OrderItem {
  productId: string
  productName: string
  quantity: number
  unitPrice: number
}

export interface Order {
  id: string
  date: string
  customerId: string
  customerName: string
  region: Region
  channel: Channel
  status: OrderStatus
  items: OrderItem[]
  total: number
}

export type OrderRow = Omit<Order, 'items'> & { itemCount: number }

export interface CustomerRow extends Customer {
  orders: number
  totalSpent: number
  lastOrder: string | null
}

export interface CustomerDetail extends CustomerRow {
  avgOrderValue: number
  history: OrderRow[]
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  size: number
}

export interface Kpi {
  current: number
  previous: number | null
}

export type Granularity = 'day' | 'week' | 'month'

/** One bucket of the time series. `previous*` is the same bucket one period earlier. */
export interface SeriesPoint {
  date: string
  end: string
  revenue: number
  orders: number
  cancelled: number
  previous: number | null
  previousDate: string | null
  /** What the seasonal model expected for this bucket (same bucket a year earlier × growth). */
  expected: number | null
}

/** One bucket after the end of the data: the seasonal model's estimate and its 80% range. */
export interface ForecastPoint {
  date: string
  end: string
  value: number
  low: number
  high: number
}

/** A bucket that landed far from what the model expected (|z| ≥ 2). */
export interface Anomaly {
  date: string
  actual: number
  expected: number
  /** actual / expected − 1 */
  change: number
}

/** Revenue of one part of the business, now and in the previous period. */
export interface Driver<K extends string> {
  key: K
  current: number
  previous: number
}

/** Cross-filters of the overview. Each breakdown ignores its own dimension, so it still shows every option. */
export interface OverviewFilters {
  region?: Region
  channel?: Channel
}

export const EVENTS = ['holidays', 'newYear'] as const
export type EventKey = (typeof EVENTS)[number]

/** A known moment in the calendar, placed on the bucket of the series that contains it. */
export interface SeriesEvent {
  key: EventKey
  date: string
  bucket: string
}

export interface DayActivity {
  date: string
  orders: number
  revenue: number
}

export interface Summary {
  period: Period
  from: string
  to: string
  granularity: Granularity
  kpis: {
    revenue: Kpi
    orders: Kpi
    avgOrderValue: Kpi
    cancellationRate: Kpi
  }
  previousFrom: string | null
  previousTo: string | null
  revenueSeries: SeriesPoint[]
  statusMix: { status: OrderStatus; orders: number }[]
  channelMix: { channel: Channel; orders: number; revenue: number }[]
  revenueByRegion: { region: Region; revenue: number; orders: number }[]
  topProducts: { productId: string; name: string; category: Category; revenue: number; units: number }[]
  events: SeriesEvent[]
  /** Every day of the last 12 months of data, for the calendar heatmap. */
  daily: DayActivity[]
  filters: OverviewFilters
  /** Where the change in revenue came from. Null when there is no previous period. */
  drivers: {
    region: Driver<Region>[]
    channel: Driver<Channel>[]
    /** Revenue change split in two: more or fewer orders (volume) and bigger or smaller orders (price). */
    volume: number
    price: number
  } | null
  /** Too few orders per bucket for the model: forecast and anomalies are left out. */
  thinData: boolean
  forecast: ForecastPoint[]
  anomalies: Anomaly[]
}
