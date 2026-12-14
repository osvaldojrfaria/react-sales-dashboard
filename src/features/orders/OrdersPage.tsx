import { useQueryClient } from '@tanstack/react-query'
import { useMutation } from '@tanstack/react-query'
import { Download, X } from 'lucide-react'
import { createContext, use, useMemo, useState } from 'react'
import { Link, Outlet, useLocation, useParams } from 'react-router'
import { api } from '../../api/client'
import { DATA_END, PERIOD_START } from '../../api/meta'
import { parseOrderQuery } from '../../api/query'
import { useOrders, orderQuery } from '../../api/queries'
import { CHANNELS, ORDER_STATUSES, REGIONS, type OrderRow } from '../../api/types'
import { AnimatedNumber } from '../../components/AnimatedNumber'
import { Avatar } from '../../components/Avatar'
import { DataTable } from '../../components/DataTable'
import { FilterPill } from '../../components/FilterPill'
import { CHANNEL_ICON, STATUS_ICON } from '../../components/icons'
import { MonthBars } from '../../components/MonthBars'
import { Pager } from '../../components/Pager'
import { SearchInput } from '../../components/SearchInput'
import { SegmentMix } from '../../components/SegmentMix'
import { EmptyState, ErrorState, Loading } from '../../components/States'
import { StatusBadge } from '../../components/StatusBadge'
import { columnHelper, type Columns } from '../../components/table'
import { useI18n } from '../../i18n/context'
import { downloadText } from '../../lib/download'
import { useUrlParams } from '../../lib/useUrlParams'
import { useToast } from '../../toast/context'
import { addDays } from '../../lib/dates'
import { canTransition } from '../../lib/motion'

const column = columnHelper<OrderRow>()

/** Date shortcuts of the toolbar; each one ends on the last day of the data. */
const DATE_SHORTCUTS = [
  ['7d', addDays(DATA_END, -6)],
  ['30d', PERIOD_START['30d']],
  ['13w', PERIOD_START['13w']],
] as const

/** Keeps the list filters in the URL when the detail panel opens. */
function OrderLink({ id }: { id: string }) {
  const { search } = useLocation()
  return (
    <Link className="mono" to={{ pathname: `/orders/${id}`, search }} viewTransition={canTransition}>
      {id}
    </Link>
  )
}

/**
 * The order whose total flies into the detail panel and back. A context, not a column dependency:
 * new column definitions would remount every cell, including the link being clicked.
 */
const MorphContext = createContext<string | undefined>(undefined)

function Total({ id, value }: { id: string; value: string }) {
  const morph = use(MorphContext) === id
  return <span style={morph ? { viewTransitionName: 'order-total' } : undefined}>{value}</span>
}

export default function OrdersPage() {
  const { t, fmt } = useI18n()
  const client = useQueryClient()
  const { params, update, clear } = useUrlParams()
  const { search } = useLocation()
  const { orderId } = useParams()
  // The order whose total flies into the detail panel and back: the last one pointed at or opened.
  // Only that row names its total, and only while the panel is closed, so every name is unique.
  const [morphId, setMorphId] = useState(orderId)
  if (orderId && orderId !== morphId) setMorphId(orderId)
  const morphTo = orderId ? undefined : morphId
  const query = parseOrderQuery(params)
  const { data, isPending, isError, isPlaceholderData, refetch } = useOrders(query)
  const notify = useToast()
  const exporter = useMutation({
    mutationFn: () => api.exportOrders(query),
    onSuccess: (csv) => {
      downloadText(csv, 'orders.csv', 'text/csv;charset=utf-8')
      const rows = csv.trimEnd().split('\r\n').length - 1
      notify('success', t('orders.exported', { count: fmt.number(rows) }))
    },
    onError: () => notify('error', t('orders.exportError')),
  })
  const filtered = Boolean(query.q || query.status || query.region || query.channel || query.from || query.to)
  const stats = data?.stats

  // The shortcut that matches the dates in the URL, if any.
  const shortcut =
    query.from || query.to
      ? (DATE_SHORTCUTS.find(([, from]) => query.from === from && query.to === DATA_END)?.[0] ?? 'custom')
      : ''

  const columns = useMemo<Columns<OrderRow>>(
    () => [
      column.accessor('id', {
        header: t('col.id'),
        cell: (c) => <OrderLink id={c.getValue()} />,
        meta: { className: 'c-id' },
      }),
      column.accessor('date', {
        header: t('col.date'),
        cell: (c) => fmt.date(c.getValue()),
        meta: { className: 'c-date' },
      }),
      column.accessor('customerName', {
        header: t('col.customer'),
        cell: (c) => (
          <span className="person">
            <Avatar id={c.row.original.customerId} name={c.getValue()} />
            {c.getValue()}
          </span>
        ),
        meta: { className: 'c-customer' },
      }),
      column.accessor('region', {
        header: t('col.region'),
        cell: (c) => t(`region.${c.row.original.region}`),
        meta: { className: 'c-region' },
      }),
      column.accessor('channel', {
        header: t('col.channel'),
        enableSorting: false,
        cell: (c) => {
          const Icon = CHANNEL_ICON[c.row.original.channel]
          return (
            <span className="with-icon">
              <Icon size={15} aria-hidden />
              {t(`channel.${c.row.original.channel}`)}
            </span>
          )
        },
        meta: { className: 'c-channel' },
      }),
      column.accessor('status', {
        header: t('col.status'),
        cell: (c) => <StatusBadge status={c.row.original.status} />,
        meta: { className: 'c-status' },
      }),
      column.accessor('itemCount', {
        header: t('col.items'),
        enableSorting: false,
        meta: { numeric: true, className: 'c-items' },
      }),
      column.accessor('total', {
        header: t('col.total'),
        cell: (c) => <Total id={c.row.original.id} value={fmt.currency(c.getValue())} />,
        meta: { numeric: true, className: 'c-total' },
      }),
    ],
    [t, fmt],
  )

  return (
    <>
      <title>{`${t('orders.title')} · ${t('app.name')}`}</title>
      <section
        className="hero hero-compact"
        aria-labelledby="orders-title"
        aria-busy={isPlaceholderData || undefined}
      >
        <div className="hero-top">
          <div>
            <p className="kicker">
              {query.from || query.to
                ? `${query.from ? fmt.date(query.from) : '…'} – ${query.to ? fmt.date(query.to) : '…'}`
                : t('orders.allDates')}
            </p>
            <h1 className="headline" id="orders-title">
              {t('orders.title')}
            </h1>
            <p className="hero-sub" aria-live="polite">
              {data ? t('orders.count', { count: fmt.number(data.total) }) : ' '}
              {isPlaceholderData && <span className="updating"> · {t('state.updating')}</span>}
            </p>
          </div>
          <button
            type="button"
            className="button button-light"
            disabled={exporter.isPending}
            onClick={() => exporter.mutate()}
          >
            <Download size={16} aria-hidden />
            {exporter.isPending ? t('orders.exporting') : t('orders.export')}
          </button>
        </div>
        {isPending && <div className="skeleton hero-grid-skeleton" aria-hidden />}
        {stats && (
          <div className="hero-grid">
            <dl className="hero-stats">
              <div>
                <dt>{t('kpi.revenue')}</dt>
                <dd>
                  <AnimatedNumber value={stats.revenue} format={fmt.compactCurrency} />
                </dd>
              </div>
              <div>
                <dt>{t('kpi.avgOrderValue')}</dt>
                <dd>
                  <AnimatedNumber value={stats.avgOrderValue} format={fmt.currency} />
                </dd>
              </div>
              <div>
                <dt>{t('kpi.cancellationRate')}</dt>
                <dd>
                  <AnimatedNumber value={stats.cancellationRate} format={fmt.percent} />
                </dd>
              </div>
            </dl>
            <div className="hero-panel">
              <SegmentMix
                level={2}
                title={t('chart.status')}
                selected={query.status}
                onSelect={(status) => update({ status: query.status === status ? undefined : status })}
                segments={stats.byStatus.map(({ status, orders }) => {
                  const Icon = STATUS_ICON[status]
                  return {
                    key: status,
                    label: t(`status.${status}`),
                    value: orders,
                    color: `var(--status-${status})`,
                    icon: <Icon size={16} aria-hidden />,
                  }
                })}
              />
            </div>
            <div className="hero-panel hero-panel-wide">
              <h2 className="mix-title">{t('orders.byMonth')}</h2>
              <p className="panel-hint">{t('orders.byMonthHint')}</p>
              <MonthBars
                label={t('orders.byMonth')}
                months={stats.byMonth.map((m) => ({ month: m.month, value: m.orders }))}
                describe={(orders) => t('heat.orders', { orders: fmt.number(orders) })}
                from={query.from}
                to={query.to}
                last={DATA_END}
                onSelect={(range) => update({ from: range.from, to: range.to })}
              />
            </div>
          </div>
        )}
      </section>

      <div className="list-toolbar" role="search">
        <SearchInput
          label={t('filter.search')}
          placeholder={t('orders.searchHint')}
          value={query.q}
          onCommit={(q) => update({ q })}
          compact
        />
        <FilterPill
          label={t('filter.status')}
          value={query.status ?? ''}
          options={[['', t('filter.all')], ...ORDER_STATUSES.map((s) => [s, t(`status.${s}`)] as const)]}
          onChange={(status) => update({ status })}
        />
        <FilterPill
          label={t('filter.region')}
          value={query.region ?? ''}
          options={[['', t('filter.all')], ...REGIONS.map((r) => [r, t(`region.${r}`)] as const)]}
          onChange={(region) => update({ region })}
        />
        <FilterPill
          label={t('filter.channel')}
          value={query.channel ?? ''}
          options={[['', t('filter.allChannels')], ...CHANNELS.map((c) => [c, t(`channel.${c}`)] as const)]}
          onChange={(channel) => update({ channel })}
        />
        <FilterPill
          label={t('period.label')}
          value={shortcut}
          options={[
            ['', t('period.any')],
            ...DATE_SHORTCUTS.map(([key]) => [key, t(`period.${key}`)] as const),
            ...(shortcut === 'custom' ? [['custom', t('period.custom')] as const] : []),
          ]}
          onChange={(key) => {
            if (key === 'custom') return
            const from = DATE_SHORTCUTS.find(([k]) => k === key)?.[1]
            update({ from, to: from && DATA_END })
          }}
        />
        <span className={`filter-pill date-pill${query.from || query.to ? ' is-active' : ''}`}>
          <label htmlFor="from">{t('filter.from')}</label>
          <input
            id="from"
            type="date"
            value={query.from ?? ''}
            max={query.to}
            onChange={(e) => update({ from: e.target.value })}
          />
          <label htmlFor="to">{t('filter.to')}</label>
          <input
            id="to"
            type="date"
            value={query.to ?? ''}
            min={query.from}
            onChange={(e) => update({ to: e.target.value })}
          />
        </span>
        {filtered && (
          <button type="button" className="filter-clear" onClick={() => clear(['size'])}>
            <X size={14} aria-hidden />
            {t('filter.reset')}
          </button>
        )}
      </div>

      {isPending ? (
        <Loading />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <MorphContext value={morphTo}>
            <DataTable
              onRowIntent={(row) => {
                void client.prefetchQuery(orderQuery(row.id))
                if (!orderId) setMorphId(row.id)
              }}
              caption={t('orders.caption')}
              columns={columns}
              data={data.items}
              getRowId={(row) => row.id}
              sort={{ id: query.sort, desc: query.dir === 'desc' }}
              onSort={(sort, desc) => update({ sort, dir: desc ? 'desc' : 'asc' })}
              busy={isPlaceholderData}
              rowLink={(row) => ({ pathname: `/orders/${row.id}`, search })}
              activeRowId={orderId}
              className="cards-on-phone"
            />
          </MorphContext>
          <Pager
            page={data.page}
            size={data.size}
            total={data.total}
            onPage={(page) => update({ page })}
            onSize={(size) => update({ size })}
          />
        </>
      )}
      <Outlet />
    </>
  )
}
