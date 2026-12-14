import { DATA_END, DATA_START, PERIOD_START } from '../api/meta'
import type { Activity, Channel, OrderStatus, Period, Region, Segment } from '../api/types'
import { addDays, addMonths } from './dates'

/**
 * "Ask your data": turns a question typed in English or Portuguese into the page and filters
 * that answer it, e.g. "cancelled orders in Europe last quarter" or "receita mobile vs ano passado".
 * A small deterministic parser, not a language model: every phrase it knows is listed below,
 * so it is predictable, instant and testable. Unknown words are ignored.
 */
export type AskPage = 'overview' | 'orders' | 'customers'

export interface Asked {
  page: AskPage
  region?: Region
  channel?: Channel
  status?: OrderStatus
  segment?: Segment
  activity?: Activity
  /** Set when the range is one of the presets, so the overview can highlight it. */
  period?: Period
  from?: string
  to?: string
  compare?: 'year'
  /** "Biggest orders": sort by order total, largest first. */
  biggest?: true
}

/** Lower case, no accents, words separated by single spaces and padded, so " word " matches whole words. */
export const normalize = (text: string) =>
  ` ${text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `

type Vocabulary<T extends string> = Record<T, string[]>

const PAGES: Vocabulary<AskPage> = {
  overview: ['revenue', 'sales', 'overview', 'performance', 'receita', 'receitas', 'vendas', 'faturamento'],
  orders: ['order', 'orders', 'purchases', 'pedido', 'pedidos', 'compras'],
  customers: ['customer', 'customers', 'client', 'clients', 'buyers', 'cliente', 'clientes', 'compradores'],
}
const REGION_WORDS: Vocabulary<Region> = {
  na: ['north america', 'america do norte', 'usa', 'eua', 'united states', 'estados unidos', 'canada'],
  eu: ['europe', 'european', 'europa', 'europeu', 'europeus', 'europeias'],
  latam: ['latin america', 'latam', 'america latina', 'south america', 'america do sul', 'brazil', 'brasil'],
  apac: ['asia pacific', 'asia pacifico', 'apac', 'asia', 'pacific', 'australia', 'japan', 'japao'],
  mea: ['middle east', 'oriente medio', 'africa', 'mea'],
}
const CHANNEL_WORDS: Vocabulary<Channel> = {
  web: ['web', 'website', 'site', 'desktop'],
  mobile: ['mobile', 'app', 'apps', 'celular', 'aplicativo', 'smartphone', 'phone'],
  marketplace: ['marketplace', 'marketplaces'],
}
const STATUS_WORDS: Vocabulary<OrderStatus> = {
  processing: ['processing', 'pending', 'em processamento', 'processando', 'pendente', 'pendentes'],
  shipped: ['shipped', 'in transit', 'enviado', 'enviados', 'em transito', 'despachado', 'despachados'],
  delivered: ['delivered', 'entregue', 'entregues'],
  cancelled: [
    'cancelled',
    'canceled',
    'cancellation',
    'cancellations',
    'cancelado',
    'cancelados',
    'cancelamento',
    'cancelamentos',
  ],
}
const SEGMENT_WORDS: Vocabulary<Segment> = {
  consumer: ['consumer', 'consumers', 'b2c', 'consumidor', 'consumidores', 'pessoa fisica'],
  business: ['business', 'businesses', 'b2b', 'company', 'companies', 'empresa', 'empresas', 'corporate'],
}
const ACTIVITY_WORDS: Vocabulary<Activity> = {
  active: ['active', 'ativo', 'ativos', 'ativa', 'ativas'],
  atRisk: ['at risk', 'em risco', 'risk', 'risco'],
  lapsed: ['lapsed', 'inactive', 'churned', 'lost', 'inativo', 'inativos', 'perdidos', 'sumidos'],
}
const BIGGEST = ['biggest', 'largest', 'top', 'maiores', 'melhores']
const VERSUS = [' vs ', ' versus ', ' compared ', ' comparado ', ' contra ', ' em relacao ', ' comparacao ']
const LAST_YEAR = ['last year', 'previous year', 'a year ago', 'ano passado', 'ano anterior']
const YEAR_OVER_YEAR = ['year over year', 'yoy', 'ano a ano', 'ano contra ano', 'na comparacao anual']

// Ambiguous short forms are left out on purpose: "may", "mar" (sea), "set", "out", "ago".
const MONTHS = [
  ['january', 'janeiro', 'jan'],
  ['february', 'fevereiro', 'feb', 'fev'],
  ['march', 'marco'],
  ['april', 'abril', 'apr', 'abr'],
  ['maio'],
  ['june', 'junho', 'jun'],
  ['july', 'julho', 'jul'],
  ['august', 'agosto', 'aug'],
  ['september', 'setembro', 'sep', 'sept'],
  ['october', 'outubro', 'oct'],
  ['november', 'novembro', 'nov'],
  ['december', 'dezembro', 'dec', 'dez'],
]
const UNIT_DAYS: Record<string, 'day' | 'week' | 'month' | 'year'> = {
  day: 'day',
  days: 'day',
  dia: 'day',
  dias: 'day',
  week: 'week',
  weeks: 'week',
  semana: 'week',
  semanas: 'week',
  month: 'month',
  months: 'month',
  mes: 'month',
  meses: 'month',
  year: 'year',
  years: 'year',
  ano: 'year',
  anos: 'year',
}
const QUARTER_WORDS = [
  ['first quarter', 'primeiro trimestre', '1o trimestre', '1 trimestre'],
  ['second quarter', 'segundo trimestre', '2o trimestre', '2 trimestre'],
  ['third quarter', 'terceiro trimestre', '3o trimestre', '3 trimestre'],
  ['fourth quarter', 'quarto trimestre', '4o trimestre', '4 trimestre'],
]

/** Finds the first value whose phrases appear in the text, and removes the phrase so it is not read twice. */
class Text {
  value: string
  constructor(value: string) {
    this.value = value
  }
  has(phrase: string) {
    return this.value.includes(phrase.startsWith(' ') ? phrase : ` ${phrase} `)
  }
  take(phrase: string) {
    if (!this.has(phrase)) return false
    this.value = this.value.replace(` ${phrase.trim()} `, ' ')
    return true
  }
  pick<T extends string>(words: Vocabulary<T>): T | undefined {
    for (const [key, phrases] of Object.entries(words) as [T, string[]][])
      if (phrases.some((phrase) => this.take(phrase))) return key
    return undefined
  }
}

const monthStart = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}-01`
const monthEnd = (start: string, months = 1) => addDays(addMonths(start, months), -1)
const latestYear = Number(DATA_END.slice(0, 4))
/** The most recent year in which a date (month, day) had already started by the end of the data. */
const yearFor = (month: number) => (monthStart(latestYear, month) <= DATA_END ? latestYear : latestYear - 1)

/** A date range in the text, relative to the last day of the data (the dashboard's "today"). */
function readRange(text: Text): { from: string; to: string } | null {
  const year = text.value.match(/ (20\d\d) /)?.[1]
  if (year) text.take(year)
  const y = year ? Number(year) : null

  const last = text.value.match(/ (?:last|past|ultimos|ultimas|nos ultimos|nas ultimas) (\d{1,3}) (\w+) /)
  if (last && UNIT_DAYS[last[2]]) {
    text.value = text.value.replace(last[0], ' ')
    const n = Number(last[1])
    const unit = UNIT_DAYS[last[2]]
    const from =
      unit === 'day'
        ? addDays(DATA_END, 1 - n)
        : unit === 'week'
          ? addDays(DATA_END, 1 - 7 * n)
          : addDays(addMonths(DATA_END, unit === 'month' ? -n : -12 * n), 1)
    return { from, to: DATA_END }
  }

  const quarterNumber =
    Number(text.value.match(/ q([1-4]) /)?.[1] ?? 0) ||
    QUARTER_WORDS.findIndex((words) => words.some((w) => text.has(w))) + 1
  if (quarterNumber) {
    text.value = text.value.replace(/ q[1-4] /, ' ')
    QUARTER_WORDS[quarterNumber - 1].forEach((w) => text.take(w))
    const first = (quarterNumber - 1) * 3 + 1
    const start = monthStart(y ?? yearFor(first), first)
    return { from: start, to: monthEnd(start, 3) }
  }
  if (['last quarter', 'ultimo trimestre', 'trimestre passado'].some((w) => text.take(w))) {
    // The last full quarter before the end of the data.
    const month = Number(DATA_END.slice(5, 7))
    const end = monthStart(latestYear, month - ((month - 1) % 3))
    return { from: addMonths(end, -3), to: addDays(end, -1) }
  }

  const holiday = ['holiday season', 'holidays', 'christmas', 'black friday', 'natal', 'fim de ano']
  if (holiday.some((w) => text.take(w))) {
    const start = monthStart(y ?? yearFor(11), 11)
    return { from: start, to: monthEnd(start, 2) }
  }

  const month = MONTHS.findIndex((names) => names.some((name) => text.take(name))) + 1
  if (month) {
    const start = monthStart(y ?? yearFor(month), month)
    return { from: start, to: monthEnd(start) }
  }
  if (['last month', 'mes passado', 'ultimo mes'].some((w) => text.take(w))) {
    const start = addMonths(`${DATA_END.slice(0, 7)}-01`, -1)
    return { from: start, to: monthEnd(start) }
  }
  if (['this month', 'este mes', 'esse mes', 'neste mes'].some((w) => text.take(w)))
    return { from: `${DATA_END.slice(0, 7)}-01`, to: DATA_END }
  if (['last week', 'semana passada', 'ultima semana'].some((w) => text.take(w)))
    return { from: addDays(DATA_END, -6), to: DATA_END }
  if (['this year', 'ytd', 'este ano', 'esse ano', 'neste ano'].some((w) => text.take(w)))
    return { from: `${latestYear}-01-01`, to: DATA_END }
  if (LAST_YEAR.some((w) => text.take(w)))
    return { from: `${latestYear - 1}-01-01`, to: `${latestYear - 1}-12-31` }
  if (y) return { from: `${y}-01-01`, to: `${y}-12-31` }
  return null
}

export function ask(question: string): Asked | null {
  const text = new Text(normalize(question))
  if (text.value.trim().length < 2) return null

  // "vs last year" is a comparison, not a date range: read it first and take its words out.
  const compare =
    YEAR_OVER_YEAR.some((w) => text.take(w)) ||
    (VERSUS.some((w) => text.has(w)) && LAST_YEAR.some((w) => text.take(w)))

  const asked: Omit<Asked, 'page'> = {}
  const range = readRange(text)
  if (range) {
    const from = range.from < DATA_START ? DATA_START : range.from
    const to = range.to > DATA_END ? DATA_END : range.to
    if (from <= to) {
      const preset = (Object.keys(PERIOD_START) as Period[]).find(
        (p) => PERIOD_START[p] === from && to === DATA_END,
      )
      Object.assign(asked, preset ? { period: preset } : {}, { from, to })
    }
  }
  if (compare) asked.compare = 'year'
  // Multi-word phrases first, so "at risk" is not read as "risk" twice and "asia pacific" stays one region.
  const region = text.pick(REGION_WORDS)
  const channel = text.pick(CHANNEL_WORDS)
  const status = text.pick(STATUS_WORDS)
  const segment = text.pick(SEGMENT_WORDS)
  const activity = text.pick(ACTIVITY_WORDS)
  const biggest = BIGGEST.some((w) => text.take(w))
  // The page: the one named in the question (lists win over the overview, which they also total),
  // else the one that can apply the filters found.
  const named = (['customers', 'orders', 'overview'] as const).find((page) =>
    PAGES[page].some((w) => text.has(w)),
  )
  const page: AskPage = named ?? (segment || activity ? 'customers' : status ? 'orders' : 'overview')
  if (region) asked.region = region
  if (channel && page !== 'customers') asked.channel = channel
  if (status && page === 'orders') asked.status = status
  if (segment && page === 'customers') asked.segment = segment
  if (activity && page === 'customers') asked.activity = activity
  if (biggest && page === 'orders') asked.biggest = true
  if (page === 'customers') {
    delete asked.from
    delete asked.to
    delete asked.period
    delete asked.compare
  }
  if (page === 'orders') {
    delete asked.period
    delete asked.compare
  }
  // A question with nothing but a page name is a page jump, which the palette already offers.
  return Object.keys(asked).length ? { page, ...asked } : null
}

/** The URL that shows the answer. */
export function askUrl(asked: Asked): string {
  const { page, period, from, to, biggest, compare, ...filters } = asked
  const params = new URLSearchParams(filters as Record<string, string>)
  if (page === 'overview') {
    if (period) params.set('period', period)
    else if (from && to) {
      params.set('from', from)
      params.set('to', to)
    }
    if (compare) params.set('compare', compare)
    return `/?${params}`
  }
  if (from && to) {
    params.set('from', from)
    params.set('to', to)
  }
  if (biggest) {
    params.set('sort', 'total')
    params.set('dir', 'desc')
  }
  return `/${page}?${params}`
}
