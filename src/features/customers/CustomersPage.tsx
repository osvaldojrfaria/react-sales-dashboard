import { useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { parseCustomerQuery } from '../../api/query'
import { useCustomers, customerQuery } from '../../api/queries'
import { ACTIVITIES, REGIONS, SEGMENTS, type CustomerRow } from '../../api/types'
import { ActivityBadge } from '../../components/ActivityBadge'
import { AnimatedNumber } from '../../components/AnimatedNumber'
import { Avatar } from '../../components/Avatar'
import { DataTable } from '../../components/DataTable'
import { FilterPill } from '../../components/FilterPill'
import { Pager } from '../../components/Pager'
import { SearchInput } from '../../components/SearchInput'
import { SegmentMix } from '../../components/SegmentMix'
import { EmptyState, ErrorState, Loading } from '../../components/States'
import { columnHelper, type Columns } from '../../components/table'
import { useI18n } from '../../i18n/context'
import { useUrlParams } from '../../lib/useUrlParams'
import { canTransition } from '../../lib/motion'

const column = columnHelper<CustomerRow>()
const ACTIVITY_COLOR = {
  active: 'var(--activity-active)',
  atRisk: 'var(--activity-atRisk)',
  lapsed: 'var(--activity-lapsed)',
}

/** Ten bars, one per tenth of the customers by spend: how concentrated revenue is. */
function Deciles({ deciles }: { deciles: number[] }) {
  const { t, fmt } = useI18n()
  const max = Math.max(...deciles, 0.0001)
  return (
    <ol className="deciles" aria-label={t('customers.deciles')}>
      {deciles.map((share, i) => (
        <li key={i} className={i < 2 ? 'is-top' : undefined}>
          <span className="decile-value">{fmt.percent(share)}</span>
          <span className="decile-track">
            <span className="decile-bar" style={{ blockSize: `${(share / max) * 100}%` }} />
          </span>
          <span className="decile-label">
            <span className="visually-hidden">{t('customers.decile', { n: i + 1 })}</span>
            <span aria-hidden="true">{`${i * 10}–${(i + 1) * 10}%`}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

export default function CustomersPage() {
  const client = useQueryClient()
  const { t, fmt } = useI18n()
  const { params, update, clear } = useUrlParams()
  const query = parseCustomerQuery(params)
  const { data, isPending, isError, isPlaceholderData, refetch } = useCustomers(query)
  const stats = data?.stats
  const filtered = Boolean(query.q || query.region || query.segment || query.activity)
  const top = data ? Math.max(...data.items.map((c) => c.totalSpent), 1) : 1

  const columns = useMemo<Columns<CustomerRow>>(
    () => [
      column.accessor('name', {
        header: t('col.name'),
        cell: (c) => (
          <span className="person">
            <Avatar id={c.row.original.id} name={c.row.original.name} morph />
            <span className="cell-stack">
              <Link to={`/customers/${c.row.original.id}`} viewTransition={canTransition}>
                <span className="morph-name" style={{ viewTransitionName: `name-${c.row.original.id}` }}>
                  {c.row.original.name}
                </span>
              </Link>
              <span className="muted">{c.row.original.email}</span>
            </span>
          </span>
        ),
        meta: { className: 'c-name' },
      }),
      column.accessor('region', {
        header: t('col.region'),
        cell: (c) => t(`region.${c.row.original.region}`),
        meta: { className: 'c-region' },
      }),
      column.accessor('segment', {
        header: t('col.segment'),
        enableSorting: false,
        cell: (c) => <span className="tag">{t(`segment.${c.row.original.segment}`)}</span>,
        meta: { className: 'c-segment' },
      }),
      column.accessor('orders', { header: t('col.orders'), meta: { numeric: true, className: 'c-orders' } }),
      column.accessor('totalSpent', {
        header: t('col.totalSpent'),
        cell: (c) => (
          <span className="spend">
            {fmt.currency(c.row.original.totalSpent)}
            <span className="spend-track" aria-hidden="true">
              <span
                className="spend-bar"
                style={{ inlineSize: `${(c.row.original.totalSpent / top) * 100}%` }}
              />
            </span>
          </span>
        ),
        meta: { numeric: true, className: 'c-spent' },
      }),
      column.accessor('lastOrder', {
        header: t('col.lastOrder'),
        cell: (c) =>
          c.row.original.lastOrder ? (
            <span className="cell-stack">
              <span className="cell-date">{fmt.date(c.row.original.lastOrder)}</span>
              <span className="muted">{fmt.ago(c.row.original.lastOrder)}</span>
            </span>
          ) : (
            '—'
          ),
        meta: { className: 'c-last' },
      }),
      column.accessor('activity', {
        header: t('activity.label'),
        enableSorting: false,
        cell: (c) => <ActivityBadge activity={c.row.original.activity} />,
        meta: { className: 'c-activity' },
      }),
    ],
    [t, fmt, top],
  )

  return (
    <>
      <title>{`${t('customers.title')} · ${t('app.name')}`}</title>
      <section
        className="hero hero-compact"
        aria-labelledby="customers-title"
        aria-busy={isPlaceholderData || undefined}
      >
        <div className="hero-top">
          <div>
            <p className="kicker">{t('customers.kicker')}</p>
            <h1 className="headline" id="customers-title">
              {t('customers.title')}
            </h1>
            <p className="hero-sub" aria-live="polite">
              {data ? t('customers.count', { count: fmt.number(data.total) }) : ' '}
              {isPlaceholderData && <span className="updating"> · {t('state.updating')}</span>}
            </p>
          </div>
        </div>
        {isPending && <div className="skeleton hero-grid-skeleton" aria-hidden />}
        {stats && (
          <div className="hero-grid">
            <dl className="hero-stats">
              <div>
                <dt>{t('customers.revenue')}</dt>
                <dd>
                  <AnimatedNumber value={stats.revenue} format={fmt.compactCurrency} />
                </dd>
              </div>
              <div>
                <dt>{t('customers.avgLifetime')}</dt>
                <dd>
                  <AnimatedNumber value={stats.avgLifetimeValue} format={fmt.currency} />
                </dd>
              </div>
              <div>
                <dt>{t('customers.topShare')}</dt>
                <dd>
                  <AnimatedNumber value={stats.deciles[0] + stats.deciles[1]} format={fmt.percent} />
                </dd>
              </div>
            </dl>
            <div className="hero-panel hero-panel-wide">
              <h2 className="mix-title">{t('customers.concentration')}</h2>
              <p className="panel-hint">
                {t('customers.concentrationHint', {
                  share: fmt.percent(stats.deciles[0] + stats.deciles[1]),
                })}
              </p>
              <Deciles deciles={stats.deciles} />
            </div>
            <div className="hero-panel">
              <SegmentMix
                level={2}
                title={t('activity.label')}
                selected={query.activity}
                onSelect={(activity) =>
                  update({ activity: query.activity === activity ? undefined : activity })
                }
                segments={stats.byActivity.map(({ activity, customers }) => ({
                  key: activity,
                  label: t(`activity.${activity}`),
                  value: customers,
                  color: ACTIVITY_COLOR[activity],
                }))}
              />
              <p className="panel-hint">{t('activity.legend')}</p>
            </div>
          </div>
        )}
      </section>

      <div className="list-toolbar" role="search">
        <SearchInput
          label={t('filter.search')}
          placeholder={t('customers.searchHint')}
          value={query.q}
          onCommit={(q) => update({ q })}
          compact
        />
        <FilterPill
          label={t('filter.region')}
          value={query.region ?? ''}
          options={[['', t('filter.all')], ...REGIONS.map((r) => [r, t(`region.${r}`)] as const)]}
          onChange={(region) => update({ region })}
        />
        <FilterPill
          label={t('filter.segment')}
          value={query.segment ?? ''}
          options={[['', t('filter.allSegments')], ...SEGMENTS.map((s) => [s, t(`segment.${s}`)] as const)]}
          onChange={(segment) => update({ segment })}
        />
        <FilterPill
          label={t('activity.label')}
          value={query.activity ?? ''}
          options={[['', t('filter.all')], ...ACTIVITIES.map((a) => [a, t(`activity.${a}`)] as const)]}
          onChange={(activity) => update({ activity })}
        />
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
            onRowIntent={(row) => void client.prefetchQuery(customerQuery(row.id))}
            caption={t('customers.caption')}
            columns={columns}
            data={data.items}
            getRowId={(row) => row.id}
            sort={{ id: query.sort, desc: query.dir === 'desc' }}
            onSort={(sort, desc) => update({ sort, dir: desc ? 'desc' : 'asc' })}
            busy={isPlaceholderData}
            rowLink={(row) => `/customers/${row.id}`}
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
    </>
  )
}
