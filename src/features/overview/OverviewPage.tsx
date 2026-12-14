import { ArrowRight, SlidersHorizontal, X } from 'lucide-react'
import { lazy, Suspense, useDeferredValue } from 'react'
import { Link } from 'react-router'
import { useSummary } from '../../api/queries'
import { CHANNELS, COMPARES, PERIODS, REGIONS, type Summary } from '../../api/types'
import { AnimatedNumber } from '../../components/AnimatedNumber'
import { FilterPill } from '../../components/FilterPill'
import { KpiCard } from '../../components/KpiCard'
import { ErrorState } from '../../components/States'
import { orderCount, useI18n, type I18n } from '../../i18n/context'

// The world map (shapes + projection) is the heaviest part of the page: load it on its own.
const RegionMap = lazy(() => import('./RegionMap'))
import { CalendarHeatmap } from './CalendarHeatmap'
import { RegionBars, RevenueChart, StatusAndChannels, TopProducts } from './charts'
import { Drivers } from './Drivers'
import { ordersLink, useOverviewQuery } from './filters'
import { RangePicker } from './RangePicker'
import { canTransition } from '../../lib/motion'

/** The page title states the finding, like a newspaper headline. */
function headline(i18n: I18n, s: Summary) {
  const { t, fmt } = i18n
  const { revenue, orders, avgOrderValue } = s.kpis
  const range =
    s.period !== 'custom'
      ? t(`phrase.${s.period}`)
      : s.from === s.to
        ? t('phrase.day', { date: fmt.date(s.from) })
        : t('phrase.custom', {
            from: (s.from.slice(0, 4) === s.to.slice(0, 4) ? fmt.day : fmt.date)(s.from),
            to: fmt.date(s.to),
          })
  const figures = { orders: orderCount(i18n, orders.current), aov: fmt.currency(avgOrderValue.current) }
  const sub =
    s.previousFrom === null || s.previousTo === null
      ? t('headline.subTotal', figures)
      : t('headline.sub', { ...figures, range: fmt.range(s.previousFrom, s.previousTo) })
  // No earlier period, or one without sales: there is no percentage to state.
  if (!revenue.previous)
    return { title: t('headline.total', { value: fmt.compactCurrency(revenue.current), period: range }), sub }
  const period = s.compare === 'year' ? t('phrase.yoy', { period: range }) : range
  const change = (revenue.current - revenue.previous) / revenue.previous
  const key = Math.abs(change) < 0.005 ? 'headline.flat' : change > 0 ? 'headline.up' : 'headline.down'
  return { title: t(key, { change: fmt.percent(Math.abs(change)), period }), sub }
}

export default function OverviewPage() {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const { query, update } = useOverviewQuery()
  const { period } = query
  const filtered = Boolean(query.region || query.channel)
  const { data, isPending, isError, isPlaceholderData, refetch } = useSummary(query)
  const head = data && headline(i18n, data)
  // The headline and main chart come first; the cards below render right after, without blocking input.
  const below = useDeferredValue(data)
  const belowSeries = below?.revenueSeries ?? []

  const revenue = data?.kpis.revenue
  const versus = t(below?.compare === 'year' ? 'kpi.vsYear' : 'kpi.vsPrevious')

  return (
    <>
      <title>{`${t('nav.overview')} · ${t('app.name')}`}</title>
      <section className="hero" aria-labelledby="overview-title" aria-busy={isPlaceholderData || undefined}>
        <div className="hero-top">
          <div>
            <p className="kicker">
              {data ? fmt.range(data.from, data.to) : t('nav.overview')}
              {data?.filters.region && (
                <span className="kicker-tag">{t(`region.${data.filters.region}`)}</span>
              )}
              {data?.filters.channel && (
                <span className="kicker-tag">{t(`channel.${data.filters.channel}`)}</span>
              )}
            </p>
            <h1 className="headline" id="overview-title">
              {head?.title ?? t('nav.overview')}
            </h1>
            {head && <p className="hero-sub">{head.sub}</p>}
            <div className="filter-bar" role="group" aria-label={t('filter.label')}>
              <SlidersHorizontal size={16} aria-hidden className="filter-icon" />
              <FilterPill
                label={t('filter.region')}
                value={query.region ?? ''}
                options={[['', t('filter.all')], ...REGIONS.map((r) => [r, t(`region.${r}`)] as const)]}
                onChange={(region) => update({ region })}
              />
              <FilterPill
                label={t('filter.channel')}
                value={query.channel ?? ''}
                options={[
                  ['', t('filter.allChannels')],
                  ...CHANNELS.map((c) => [c, t(`channel.${c}`)] as const),
                ]}
                onChange={(channel) => update({ channel })}
              />
              <FilterPill
                label={t('compare.label')}
                value={query.compare === 'year' ? 'year' : ''}
                options={COMPARES.map((c) => [c === 'previous' ? '' : c, t(`compare.${c}`)] as const)}
                onChange={(compare) => update({ compare })}
              />
              {filtered && (
                <button
                  type="button"
                  className="filter-clear"
                  onClick={() => update({ region: undefined, channel: undefined })}
                >
                  <X size={14} aria-hidden />
                  {t('filter.reset')}
                </button>
              )}
              {data && (
                <Link
                  className="filter-orders"
                  to={ordersLink(data, { from: data.from, to: data.to })}
                  viewTransition={canTransition}
                >
                  {t('filter.viewOrders', { orders: orderCount(i18n, data.kpis.orders.current) })}
                  <ArrowRight size={14} aria-hidden />
                </Link>
              )}
            </div>
          </div>
          <div className="hero-side">
            <div className="period-switch">
              <div className="segmented" role="group" aria-label={t('period.label')}>
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={p === period}
                    onClick={() => update({ period: p, from: undefined, to: undefined })}
                  >
                    {t(`period.${p}`)}
                  </button>
                ))}
              </div>
              <RangePicker
                active={period === 'custom'}
                from={data?.from ?? query.from ?? ''}
                to={data?.to ?? query.to ?? ''}
                onApply={(range) => update({ ...range, period: undefined })}
              />
            </div>
            {revenue && (
              <div className="hero-figure">
                <h2 className="kpi-label">{t('kpi.revenue')}</h2>
                <p className="hero-value">
                  <AnimatedNumber value={revenue.current} format={fmt.compactCurrency} />
                </p>
                <p className="hero-note">
                  {fmt.currency(revenue.current)}
                  <br />
                  {revenue.previous === null
                    ? t('kpi.noPrevious')
                    : t(data.compare === 'year' ? 'kpi.yearValue' : 'kpi.previousValue', {
                        value: fmt.compactCurrency(revenue.previous),
                      })}
                </p>
              </div>
            )}
          </div>
        </div>
        {isPending ? (
          <div className="skeleton hero-skeleton" role="status">
            <span className="visually-hidden">{t('state.loading')}</span>
          </div>
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : (
          <>
            <RevenueChart summary={data} />
          </>
        )}
      </section>

      {data && below && (
        <div className="overview-body" aria-busy={isPlaceholderData || below !== data || undefined}>
          <h2 className="visually-hidden" id="kpi-title">
            {t('kpi.title')}
          </h2>
          <section className="kpis" aria-labelledby="kpi-title">
            <KpiCard
              label={t('kpi.orders')}
              kpi={below.kpis.orders}
              format={fmt.number}
              trend={belowSeries.map((p) => p.orders)}
              versus={versus}
            />
            <KpiCard
              label={t('kpi.avgOrderValue')}
              kpi={below.kpis.avgOrderValue}
              format={fmt.currency}
              trend={belowSeries.map((p) =>
                p.orders > p.cancelled ? p.revenue / (p.orders - p.cancelled) : 0,
              )}
              versus={versus}
            />
            <KpiCard
              label={t('kpi.cancellationRate')}
              kpi={below.kpis.cancellationRate}
              format={fmt.percent}
              higherIsBetter={false}
              trend={belowSeries.map((p) => (p.orders ? p.cancelled / p.orders : 0))}
              versus={versus}
            />
          </section>

          <Drivers summary={below} />

          <div className="bento">
            <section className="card bento-map" aria-labelledby="regions-title">
              <div className="card-head">
                <div>
                  <h2 id="regions-title">{t('chart.regions')}</h2>
                  <p className="chart-hint">{t('map.hint')}</p>
                </div>
              </div>
              <div className="map-layout">
                <Suspense fallback={<div className="skeleton map-skeleton" />}>
                  <RegionMap summary={below} />
                </Suspense>
                <RegionBars summary={below} />
              </div>
            </section>
            <section className="card bento-mix" aria-label={t('chart.status')}>
              <StatusAndChannels summary={below} />
            </section>
            <section className="card bento-heat" aria-labelledby="heat-title">
              <div className="card-head">
                <div>
                  <h2 id="heat-title">{t('heat.title')}</h2>
                  <p className="chart-hint">
                    {t('heat.range', {
                      from: fmt.date(below.daily[0].date),
                      to: fmt.date(below.daily[below.daily.length - 1].date),
                    })}
                  </p>
                </div>
              </div>
              <CalendarHeatmap
                days={below.daily}
                linkFor={(date) => ordersLink(below, { from: date, to: date })}
              />
            </section>
            <section className="card bento-products" aria-labelledby="products-title">
              <div className="card-head">
                <h2 id="products-title">{t('chart.topProducts')}</h2>
              </div>
              <TopProducts summary={below} />
            </section>
          </div>
        </div>
      )}
    </>
  )
}
