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
}
