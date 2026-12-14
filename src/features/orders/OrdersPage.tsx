import { useMutation } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useMemo } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { api } from '../../api/client'
import { parseOrderQuery } from '../../api/query'
import { useOrders } from '../../api/queries'
import { CHANNELS, ORDER_STATUSES, REGIONS, type OrderRow } from '../../api/types'
import { DataTable } from '../../components/DataTable'
import { columnHelper, type Columns } from '../../components/table'
import { Pager } from '../../components/Pager'
import { SearchInput } from '../../components/SearchInput'
import { Select } from '../../components/Select'
import { EmptyState, ErrorState, Loading } from '../../components/States'
import { StatusBadge } from '../../components/StatusBadge'
import { useI18n } from '../../i18n/context'
import { useToast } from '../../toast/context'
import { downloadText } from '../../lib/download'
import { useUrlParams } from '../../lib/useUrlParams'

const column = columnHelper<OrderRow>()

/** Keeps the list filters in the URL when the detail panel opens. */
function OrderLink({ id }: { id: string }) {
  const { search } = useLocation()
  return <Link to={{ pathname: `/orders/${id}`, search }}>{id}</Link>
}

export default function OrdersPage() {
  const { t, fmt } = useI18n()
  const { params, update, clear } = useUrlParams()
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

  const columns = useMemo<Columns<OrderRow>>(
    () => [
      column.accessor('id', { header: t('col.id'), cell: (c) => <OrderLink id={c.getValue()} /> }),
      column.accessor('date', { header: t('col.date'), cell: (c) => fmt.date(c.getValue()) }),
      column.accessor('customerName', { header: t('col.customer') }),
      column.accessor('region', {
        header: t('col.region'),
        cell: (c) => t(`region.${c.row.original.region}`),
      }),
      column.accessor('status', {
        header: t('col.status'),
        cell: (c) => <StatusBadge status={c.row.original.status} />,
      }),
      column.accessor('itemCount', { header: t('col.items'), enableSorting: false, meta: { numeric: true } }),
      column.accessor('total', {
        header: t('col.total'),
        cell: (c) => fmt.currency(c.getValue()),
        meta: { numeric: true },
      }),
    ],
    [t, fmt],
  )

  return (
    <>
      <title>{`${t('orders.title')} · ${t('app.name')}`}</title>
      <div className="page-header">
        <div>
          <h1>{t('orders.title')}</h1>
          <p className="muted" aria-live="polite">
            {data ? t('orders.count', { count: fmt.number(data.total) }) : ' '}
            {isPlaceholderData && <span className="updating"> · {t('state.updating')}</span>}
          </p>
        </div>
        <button
          type="button"
          className="button button-primary"
          disabled={exporter.isPending}
          onClick={() => exporter.mutate()}
        >
          <Download size={16} aria-hidden />
          {exporter.isPending ? t('orders.exporting') : t('orders.export')}
        </button>
      </div>

      <div className="filters" role="search">
        <SearchInput
          label={t('filter.search')}
          placeholder={t('orders.searchHint')}
          value={query.q}
          onCommit={(q) => update({ q })}
        />
        <Select
          label={t('filter.status')}
          value={query.status ?? ''}
          options={[['', t('filter.all')], ...ORDER_STATUSES.map((s) => [s, t(`status.${s}`)] as const)]}
          onChange={(status) => update({ status })}
        />
        <Select
          label={t('filter.region')}
          value={query.region ?? ''}
          options={[['', t('filter.all')], ...REGIONS.map((r) => [r, t(`region.${r}`)] as const)]}
          onChange={(region) => update({ region })}
        />
        <Select
          label={t('filter.channel')}
          value={query.channel ?? ''}
          options={[['', t('filter.allChannels')], ...CHANNELS.map((c) => [c, t(`channel.${c}`)] as const)]}
          onChange={(channel) => update({ channel })}
        />
        <div className="field">
          <label htmlFor="from">{t('filter.from')}</label>
          <input
            id="from"
            type="date"
            value={query.from ?? ''}
            max={query.to}
            onChange={(e) => update({ from: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="to">{t('filter.to')}</label>
          <input
            id="to"
            type="date"
            value={query.to ?? ''}
            min={query.from}
            onChange={(e) => update({ to: e.target.value })}
          />
        </div>
        <button type="button" className="button" onClick={() => clear(['size'])}>
          {t('filter.reset')}
        </button>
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
