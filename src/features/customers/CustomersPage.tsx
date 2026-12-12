import { useMemo } from 'react'
import { Link } from 'react-router'
import { parseCustomerQuery } from '../../api/query'
import { useCustomers } from '../../api/queries'
import { REGIONS, type CustomerRow } from '../../api/types'
import { DataTable } from '../../components/DataTable'
import { columnHelper, type Columns } from '../../components/table'
import { Pager } from '../../components/Pager'
import { SearchInput } from '../../components/SearchInput'
import { Select } from '../../components/Select'
import { EmptyState, ErrorState, Loading } from '../../components/States'
import { useI18n } from '../../i18n/context'
import { useUrlParams } from '../../lib/useUrlParams'

const column = columnHelper<CustomerRow>()

export default function CustomersPage() {
  const { t, fmt } = useI18n()
  const { params, update, clear } = useUrlParams()
  const query = parseCustomerQuery(params)
  const { data, isPending, isError, isPlaceholderData, refetch } = useCustomers(query)

  const columns = useMemo<Columns<CustomerRow>>(
    () => [
      column.accessor('name', {
        header: t('col.name'),
        cell: (c) => (
          <div className="cell-stack">
            <Link to={`/customers/${c.row.original.id}`}>{c.row.original.name}</Link>
            <span className="muted">{c.row.original.email}</span>
          </div>
        ),
      }),
      column.accessor('region', {
        header: t('col.region'),
        cell: (c) => t(`region.${c.row.original.region}`),
      }),
      column.accessor('segment', {
        header: t('col.segment'),
        enableSorting: false,
        cell: (c) => t(`segment.${c.row.original.segment}`),
      }),
      column.accessor('orders', { header: t('col.orders'), meta: { numeric: true } }),
      column.accessor('totalSpent', {
        header: t('col.totalSpent'),
        cell: (c) => fmt.currency(c.row.original.totalSpent),
        meta: { numeric: true },
      }),
      column.accessor('lastOrder', {
        header: t('col.lastOrder'),
        cell: (c) => (c.row.original.lastOrder ? fmt.date(c.row.original.lastOrder) : '—'),
      }),
    ],
    [t, fmt],
  )

  return (
    <>
      <title>{`${t('customers.title')} · ${t('app.name')}`}</title>
      <div className="page-header">
        <div>
          <h1>{t('customers.title')}</h1>
          <p className="muted" aria-live="polite">
            {data ? t('customers.count', { count: fmt.number(data.total) }) : ' '}
            {isPlaceholderData && <span className="updating"> · {t('state.updating')}</span>}
          </p>
        </div>
      </div>

      <div className="filters" role="search">
        <SearchInput
          label={t('filter.search')}
          placeholder={t('customers.searchHint')}
          value={query.q}
          onCommit={(q) => update({ q })}
        />
        <Select
          label={t('filter.region')}
          value={query.region ?? ''}
          options={[['', t('filter.all')], ...REGIONS.map((r) => [r, t(`region.${r}`)] as const)]}
          onChange={(region) => update({ region })}
        />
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
            caption={t('customers.caption')}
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
    </>
  )
}
