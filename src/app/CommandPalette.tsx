import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  CalendarRange,
  Languages,
  LayoutDashboard,
  Moon,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useDeferredValue, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/client'
import { parseCustomerQuery, parseOrderQuery, parseOverviewQuery } from '../api/query'
import { PERIODS } from '../api/types'
import { LOCALES, orderCount, useI18n, type I18n, type Locale } from '../i18n/context'
import { ask, askUrl, type Asked } from '../lib/ask'
import { useTheme } from '../theme/context'

type Group = 'answer' | 'try' | 'pages' | 'actions' | 'orders' | 'customers'

interface Item {
  id: string
  group: Group
  label: string
  detail?: string
  icon: LucideIcon
  run: () => void
  /** Keeps the palette open (examples fill in the question instead of going somewhere). */
  keepOpen?: boolean
}

const GROUPS: readonly Group[] = ['answer', 'try', 'pages', 'orders', 'customers', 'actions']
const EXAMPLES = ['ask.example1', 'ask.example2', 'ask.example3'] as const
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** The question as read back: "Orders · Europe · Cancelled · Jul 1 – Sep 30, 2026". */
function describe({ t, fmt }: Pick<I18n, 't' | 'fmt'>, a: Asked) {
  const parts = [t(`nav.${a.page}`)]
  if (a.region) parts.push(t(`region.${a.region}`))
  if (a.channel) parts.push(t(`channel.${a.channel}`))
  if (a.status) parts.push(t(`status.${a.status}`))
  if (a.segment) parts.push(t(`segment.${a.segment}`))
  if (a.activity) parts.push(t(`activity.${a.activity}`))
  if (a.period) parts.push(t(`period.${a.period}`))
  else if (a.from && a.to) parts.push(fmt.range(a.from, a.to))
  if (a.compare) parts.push(t('compare.year'))
  if (a.biggest) parts.push(t('ask.biggest'))
  return parts.join(' · ')
}

/** The answer itself, fetched with the same API the pages use. */
async function figure(a: Asked, signal: AbortSignal, { t, fmt }: Pick<I18n, 't' | 'fmt'>) {
  const params = new URLSearchParams(askUrl(a).split('?')[1])
  if (a.page === 'orders') {
    const page = await api.orders(parseOrderQuery(params))(signal)
    // Cancelled orders bring no revenue: the count is the answer.
    return a.status === 'cancelled'
      ? orderCount({ t, fmt }, page.total)
      : t('ask.orders', {
          orders: orderCount({ t, fmt }, page.total),
          revenue: fmt.compactCurrency(page.stats.revenue),
        })
  }
  if (a.page === 'customers') {
    const page = await api.customers(parseCustomerQuery(params))(signal)
    return t('ask.customers', {
      count: fmt.number(page.total),
      revenue: fmt.compactCurrency(page.stats.revenue),
    })
  }
  const s = await api.summary(parseOverviewQuery(params))(signal)
  const { revenue } = s.kpis
  return revenue.previous
    ? t('ask.revenueChange', {
        revenue: fmt.compactCurrency(revenue.current),
        change: fmt.change((revenue.current - revenue.previous) / revenue.previous),
        versus: t(s.compare === 'year' ? 'ask.vsYear' : 'ask.vsPrevious'),
      })
    : t('ask.revenue', { revenue: fmt.compactCurrency(revenue.current) })
}

/** Ctrl/⌘ K: jump to any page, run an action, or open an order or customer by name or number. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { t, fmt, locale, setLocale } = useI18n()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const q = useDeferredValue(query.trim())
  const searching = q.length >= 2

  const asked = ask(q)
  const answer = useQuery({
    queryKey: ['palette', 'answer', asked, locale],
    queryFn: ({ signal }) => figure(asked!, signal, { t, fmt }),
    enabled: asked !== null,
  })
  const orders = useQuery({
    queryKey: ['palette', 'orders', q],
    queryFn: ({ signal }) => api.orders(parseOrderQuery(new URLSearchParams({ q })))(signal),
    enabled: searching,
    placeholderData: keepPreviousData,
  })
  const customers = useQuery({
    queryKey: ['palette', 'customers', q],
    queryFn: ({ signal }) => api.customers(parseCustomerQuery(new URLSearchParams({ q })))(signal),
    enabled: searching,
    placeholderData: keepPreviousData,
  })

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    input.current?.focus()
    return () => opener?.focus()
  }, [])

  const go = (to: string) => () => void navigate(to)
  const otherLocale = (Object.keys(LOCALES) as Locale[]).find((l) => l !== locale)!
  const fixed: Item[] = [
    { id: 'page-overview', group: 'pages', label: t('nav.overview'), icon: LayoutDashboard, run: go('/') },
    { id: 'page-orders', group: 'pages', label: t('nav.orders'), icon: ShoppingBag, run: go('/orders') },
    { id: 'page-customers', group: 'pages', label: t('nav.customers'), icon: Users, run: go('/customers') },
    ...PERIODS.map((p) => ({
      id: `period-${p}`,
      group: 'actions' as const,
      label: t('palette.period', { period: t(`period.${p}`).toLowerCase() }),
      icon: CalendarRange,
      run: go(`/?period=${p}`),
    })),
    {
      id: 'theme',
      group: 'actions',
      label: theme === 'dark' ? t('theme.light') : t('theme.dark'),
      icon: theme === 'dark' ? Sun : Moon,
      run: toggleTheme,
    },
    {
      id: 'language',
      group: 'actions',
      label: t('palette.language', { language: LOCALES[otherLocale] }),
      icon: Languages,
      run: () => setLocale(otherLocale),
    },
  ]
  const needle = fold(q)
  const items: Item[] = [
    ...(asked
      ? [
          {
            id: 'answer',
            group: 'answer' as const,
            label: describe({ t, fmt }, asked),
            detail: answer.data ?? (answer.isError ? undefined : '…'),
            icon: Sparkles,
            run: go(askUrl(asked)),
          },
        ]
      : []),
    ...(q
      ? []
      : EXAMPLES.map((key) => ({
          id: key,
          group: 'try' as const,
          label: t(key),
          icon: Sparkles,
          keepOpen: true,
          run: () => {
            setQuery(t(key))
            setActive(0)
            input.current?.focus()
          },
        }))),
    ...fixed.filter((item) => fold(item.label).includes(needle)),
    ...(searching
      ? (orders.data?.items ?? []).slice(0, 5).map((o) => ({
          id: `order-${o.id}`,
          group: 'orders' as const,
          label: o.id,
          detail: `${o.customerName} · ${fmt.currency(o.total)}`,
          icon: Package,
          run: go(`/orders/${o.id}`),
        }))
      : []),
    ...(searching
      ? (customers.data?.items ?? []).slice(0, 5).map((c) => ({
          id: `customer-${c.id}`,
          group: 'customers' as const,
          label: c.name,
          detail: `${c.id} · ${t(`region.${c.region}`)}`,
          icon: User,
          run: go(`/customers/${c.id}`),
        }))
      : []),
  ].toSorted((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group))
  const current = Math.min(active, items.length - 1)
  const optionId = (item: Item) => `${listId}-${item.id}`

  function choose(item: Item) {
    if (!item.keepOpen) onClose()
    item.run()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (move && items.length) {
      event.preventDefault()
      setActive((current + move + items.length) % items.length)
    } else if (event.key === 'Enter' && items[current]) {
      event.preventDefault()
      choose(items[current])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'Tab') {
      event.preventDefault()
    }
  }

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label={t('palette.label')}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="palette-search">
          <Search size={18} aria-hidden />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={items[current] ? optionId(items[current]) : undefined}
            aria-label={t('palette.label')}
            placeholder={t('palette.placeholder')}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
          />
          <kbd>Esc</kbd>
        </div>
        <div id={listId} role="listbox" aria-label={t('palette.label')} className="palette-list">
          {GROUPS.map((group) => {
            const members = items.filter((item) => item.group === group)
            if (!members.length) return null
            return (
              <div key={group} role="group" aria-label={t(`palette.${group}`)}>
                <div className="palette-group" aria-hidden="true">
                  {t(`palette.${group}`)}
                </div>
                {members.map((item) => {
                  const Icon = item.icon
                  const selected = items[current] === item
                  return (
                    <div
                      key={item.id}
                      id={optionId(item)}
                      role="option"
                      aria-selected={selected}
                      className={`palette-option${item.group === 'answer' ? ' is-answer' : ''}`}
                      onMouseMove={() => setActive(items.indexOf(item))}
                      onClick={() => choose(item)}
                    >
                      <Icon size={18} aria-hidden />
                      <span className="palette-label">{item.label}</span>
                      {/* The space keeps label and detail apart in the option's accessible name. */}
                      {item.detail && ' '}
                      {item.detail && <span className="palette-detail">{item.detail}</span>}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
        {!items.length && <p className="palette-empty">{t('palette.empty', { q: query.trim() })}</p>}
        <p className="palette-foot">{t('palette.hint')}</p>
      </div>
    </div>
  )
}
