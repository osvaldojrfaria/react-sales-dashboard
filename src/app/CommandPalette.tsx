import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  CalendarRange,
  Languages,
  LayoutDashboard,
  Moon,
  Package,
  Search,
  ShoppingBag,
  Sun,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useDeferredValue, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/client'
import { parseCustomerQuery, parseOrderQuery } from '../api/query'
import { PERIODS } from '../api/types'
import { LOCALES, useI18n, type Locale } from '../i18n/context'
import { useTheme } from '../theme/context'

type Group = 'pages' | 'actions' | 'orders' | 'customers'

interface Item {
  id: string
  group: Group
  label: string
  detail?: string
  icon: LucideIcon
  run: () => void
}

const GROUPS: readonly Group[] = ['pages', 'orders', 'customers', 'actions']
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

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
    onClose()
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
                      className="palette-option"
                      onMouseMove={() => setActive(items.indexOf(item))}
                      onClick={() => choose(item)}
                    >
                      <Icon size={18} aria-hidden />
                      <span className="palette-label">{item.label}</span>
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
