import {
  CATEGORIES,
  type Category,
  type Channel,
  type Customer,
  type Order,
  type OrderItem,
  type OrderStatus,
  type Product,
  type Region,
} from '../api/types'
import { addDays, daysBetween, toDate } from '../lib/dates'
import { mulberry32 } from './random'

import { DATA_END, DATA_START } from '../api/meta'

/** Fictitious e-commerce company, 24 months of history. */
export { DATA_END, DATA_START }
export const DEFAULT_SEED = 20241201

export interface Dataset {
  products: Product[]
  customers: Customer[]
  orders: Order[]
}

const CUSTOMER_COUNT = 900
const PRODUCTS_PER_CATEGORY = 10

const FIRST_NAMES = [
  'Ava',
  'Liam',
  'Mia',
  'Noah',
  'Emma',
  'Lucas',
  'Sofia',
  'Mateo',
  'Chloe',
  'Ethan',
  'Isla',
  'Leo',
  'Aria',
  'Hugo',
  'Nora',
  'Kai',
  'Zoe',
  'Omar',
  'Lena',
  'Ivan',
  'Maya',
  'Theo',
  'Elena',
  'Ravi',
  'Hana',
  'Diego',
  'Freya',
  'Yusuf',
  'Clara',
  'Jonas',
  'Amara',
  'Felix',
  'Iris',
  'Tariq',
  'Julia',
  'Kenji',
  'Lucia',
  'Samir',
  'Ines',
  'Arjun',
]
const LAST_NAMES = [
  'Smith',
  'Garcia',
  'Muller',
  'Rossi',
  'Silva',
  'Kim',
  'Nguyen',
  'Cohen',
  'Novak',
  'Dubois',
  'Tanaka',
  'Okafor',
  'Larsen',
  'Moreau',
  'Haddad',
  'Kowalski',
  'Santos',
  'Fischer',
  'Ito',
  'Patel',
  'Brown',
  'Lopez',
  'Weber',
  'Costa',
  'Ali',
  'Jensen',
  'Romero',
  'Ivanova',
  'Mensah',
  'Park',
  'Walsh',
  'Reyes',
  'Becker',
  'Moretti',
  'Sato',
  'Khan',
  'Olsen',
  'Diaz',
  'Hoffman',
  'Chen',
]
const ADJECTIVES = [
  'Aurora',
  'Summit',
  'Nova',
  'Harbor',
  'Cedar',
  'Atlas',
  'Pulse',
  'Lumen',
  'Drift',
  'Ember',
  'Vista',
  'Orbit',
]
const NOUNS: Record<Category, readonly string[]> = {
  electronics: ['Headphones', 'Speaker', 'Smartwatch', 'Charger', 'Webcam'],
  home: ['Lamp', 'Throw Blanket', 'Kettle', 'Planter', 'Mirror'],
  office: ['Desk Chair', 'Notebook', 'Monitor Stand', 'Desk Organizer', 'Pen Set'],
  outdoor: ['Tent', 'Backpack', 'Water Bottle', 'Camp Stove', 'Hammock'],
  apparel: ['Rain Jacket', 'Hoodie', 'Sneakers', 'Beanie', 'Running Shorts'],
}
const PRICE_RANGE: Record<Category, readonly [number, number]> = {
  electronics: [39, 420],
  home: [15, 180],
  office: [9, 260],
  outdoor: [19, 320],
  apparel: [12, 140],
}
const REGION_WEIGHTS: readonly (readonly [Region, number])[] = [
  ['na', 0.34],
  ['eu', 0.28],
  ['apac', 0.16],
  ['latam', 0.14],
  ['mea', 0.08],
]
const CHANNEL_WEIGHTS: readonly (readonly [Channel, number])[] = [
  ['web', 0.52],
  ['mobile', 0.33],
  ['marketplace', 0.15],
]
/** Orders per month relative to the average, January..December (holiday peak). */
const SEASONALITY = [0.85, 0.8, 0.95, 0.97, 1, 0.98, 0.96, 1, 1.02, 1.08, 1.45, 1.35]

export const money = (value: number): number => Math.round(value * 100) / 100

export function generateDataset(seed = DEFAULT_SEED): Dataset {
  const random = mulberry32(seed)
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const weighted = <T>(entries: readonly (readonly [T, number])[]): T => {
    let r = random()
    for (const [value, weight] of entries) {
      r -= weight
      if (r < 0) return value
    }
    return entries[entries.length - 1][0]
  }
  const shuffle = <T>(items: T[]): T[] => {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[items[i], items[j]] = [items[j], items[i]]
    }
    return items
  }
  /** Skewed pick: low indexes are chosen more often (popular products, loyal customers). */
  const skewed = <T>(items: readonly T[], power: number): T =>
    items[Math.floor(items.length * random() ** power)]

  const products: Product[] = shuffle(
    CATEGORIES.flatMap((category) =>
      shuffle(ADJECTIVES.flatMap((adj) => NOUNS[category].map((noun) => `${adj} ${noun}`)))
        .slice(0, PRODUCTS_PER_CATEGORY)
        .map((name) => {
          const [low, high] = PRICE_RANGE[category]
          return { id: '', name, category, price: Math.floor(low + random() * (high - low)) + 0.99 }
        }),
    ),
  ).map((product, i) => ({ ...product, id: `P-${String(i + 1).padStart(3, '0')}` }))

  const customers: Customer[] = shuffle(
    FIRST_NAMES.flatMap((first) => LAST_NAMES.map((last) => [first, last] as const)),
  )
    .slice(0, CUSTOMER_COUNT)
    .map(([first, last], i) => ({
      id: `C-${String(i + 1).padStart(4, '0')}`,
      name: `${first} ${last}`,
      email: `${first}.${last}${i + 1}@example.com`.toLowerCase(),
      region: weighted(REGION_WEIGHTS),
      segment: random() < 0.22 ? 'business' : 'consumer',
      since: '',
    }))

  const orders: Order[] = []
  const lastDay = daysBetween(DATA_START, DATA_END)
  for (let day = 0; day <= lastDay; day++) {
    const date = addDays(DATA_START, day)
    const weekday = toDate(date).getUTCDay()
    const rate =
      5.7 *
      (1 + (0.45 * day) / lastDay) *
      SEASONALITY[toDate(date).getUTCMonth()] *
      (weekday === 0 || weekday === 6 ? 0.85 : 1.06)
    const count = Math.max(0, Math.round(rate + (random() - 0.5) * 2 * Math.sqrt(rate)))
    const age = lastDay - day

    for (let n = 0; n < count; n++) {
      const customer = skewed(customers, 1.6)
      const business = customer.segment === 'business'
      const items: OrderItem[] = []
      for (let line = int(1, business ? 4 : 3); line > 0; line--) {
        const product = skewed(products, 1.5)
        if (items.some((item) => item.productId === product.id)) continue
        items.push({
          productId: product.id,
          productName: product.name,
          quantity: business ? int(2, 8) : int(1, 3),
          unitPrice: product.price,
        })
      }
      const status: OrderStatus =
        random() < 0.055 ? 'cancelled' : age <= 2 ? 'processing' : age <= 6 ? 'shipped' : 'delivered'
      orders.push({
        id: `SO-${10001 + orders.length}`,
        date,
        customerId: customer.id,
        customerName: customer.name,
        region: customer.region,
        channel: weighted(CHANNEL_WEIGHTS),
        status,
        items,
        total: money(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)),
      })
    }
  }

  const firstOrder = new Map<string, string>()
  for (const order of orders)
    if (!firstOrder.has(order.customerId)) firstOrder.set(order.customerId, order.date)
  for (const customer of customers) {
    const first = firstOrder.get(customer.id)
    customer.since = first ? addDays(first, -int(0, 120)) : addDays(DATA_END, -int(10, 700))
  }

  return { products, customers, orders }
}
