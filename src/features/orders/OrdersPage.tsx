import { useMutation } from '@tanstack/react-query'
import { Download, X } from 'lucide-react'
import { useMemo } from 'react'
import { Link, Outlet, useLocation, useParams } from 'react-router'
import { api } from '../../api/client'
import { DATA_END } from '../../api/meta'
import { parseOrderQuery } from '../../api/query'
import { useOrders } from '../../api/queries'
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

const column = columnHelper<OrderRow>()

/** Keeps the list filters in the URL when the detail panel opens. */
function OrderLink({ id }: { id: string }) {
  const { search } = useLocation()
  return (
    <Link className="mono" to={{ pathname: `/orders/${id}`, search }}>
      {id}
    </Link>
  )
}

export default function OrdersPage() {
  const { t, fmt } = useI18n()
  const { params, update, clear } = useUrlParams()
  const { search } = useLocation()
  const { orderId } = useParams()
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
        cell: (c) => fmt.currency(c.getValue()),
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
          <DataTable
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
