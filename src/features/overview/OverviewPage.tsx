import { parsePeriod } from '../../api/query'
import { useSummary } from '../../api/queries'
import { PERIODS, type Summary } from '../../api/types'
import { KpiCard } from '../../components/KpiCard'
import { ErrorState } from '../../components/States'
import { useI18n, type I18n } from '../../i18n/context'
import { useUrlParams } from '../../lib/useUrlParams'
import { RegionBars, RevenueChart, StatusAndChannels, TopProducts } from './charts'

/** The page title states the finding, like a newspaper headline. */
function headline({ t, fmt }: I18n, s: Summary) {
  const { revenue, orders, avgOrderValue } = s.kpis
  const period = t(`phrase.${s.period}`)
  const sub = { orders: fmt.number(orders.current), aov: fmt.currency(avgOrderValue.current) }
  if (revenue.previous === null || s.previousFrom === null || s.previousTo === null)
    return {
      title: t('headline.total', { value: fmt.compactCurrency(revenue.current), period }),
      sub: t('headline.subTotal', sub),
    }
  const change = (revenue.current - revenue.previous) / revenue.previous
  const key = Math.abs(change) < 0.005 ? 'headline.flat' : change > 0 ? 'headline.up' : 'headline.down'
  return {
    title: t(key, { change: fmt.percent(Math.abs(change)), period }),
    sub: t('headline.sub', { ...sub, prevFrom: fmt.day(s.previousFrom), prevTo: fmt.date(s.previousTo) }),
  }
}

export default function OverviewPage() {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const { params, update } = useUrlParams()
  const period = parsePeriod(params)
  const { data, isPending, isError, isPlaceholderData, refetch } = useSummary(period)
  const head = data && headline(i18n, data)
  const series = data?.revenueSeries ?? []

  const revenue = data?.kpis.revenue

  return (
    <>
      <title>{`${t('nav.overview')} · ${t('app.name')}`}</title>
      <section className="hero" aria-labelledby="overview-title" aria-busy={isPlaceholderData || undefined}>
        <div className="hero-top">
          <div>
            <p className="kicker">
              {data ? `${fmt.day(data.from)} – ${fmt.date(data.to)}` : t('nav.overview')}
            </p>
            <h1 className="headline" id="overview-title">
              {head?.title ?? t('nav.overview')}
            </h1>
            {head && <p className="hero-sub">{head.sub}</p>}
          </div>
          <div className="hero-side">
            <div className="segmented" role="group" aria-label={t('period.label')}>
              {PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={p === period}
                  onClick={() => update({ period: p })}
                >
                  {t(`period.${p}`)}
                </button>
              ))}
            </div>
            {revenue && (
              <div className="hero-figure">
                <h2 className="kpi-label">{t('kpi.revenue')}</h2>
                <p className="hero-value">{fmt.compactCurrency(revenue.current)}</p>
                <p className="hero-note">
                  {fmt.currency(revenue.current)}
                  <br />
                  {revenue.previous === null
                    ? t('kpi.noPrevious')
                    : t('kpi.previousValue', { value: fmt.compactCurrency(revenue.previous) })}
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

      {data && (
        <div className="overview-body" aria-busy={isPlaceholderData || undefined}>
          <h2 className="visually-hidden" id="kpi-title">
            {t('kpi.title')}
          </h2>
          <section className="kpis" aria-labelledby="kpi-title">
            <KpiCard
              label={t('kpi.orders')}
              kpi={data.kpis.orders}
              format={fmt.number}
              trend={series.map((p) => p.orders)}
            />
            <KpiCard
              label={t('kpi.avgOrderValue')}
              kpi={data.kpis.avgOrderValue}
              format={fmt.currency}
              trend={series.map((p) => (p.orders > p.cancelled ? p.revenue / (p.orders - p.cancelled) : 0))}
            />
            <KpiCard
              label={t('kpi.cancellationRate')}
              kpi={data.kpis.cancellationRate}
              format={fmt.percent}
              higherIsBetter={false}
              trend={series.map((p) => (p.orders ? p.cancelled / p.orders : 0))}
            />
          </section>

          <div className="grid-3">
            <section className="card" aria-labelledby="regions-title">
              <div className="card-head">
                <h2 id="regions-title">{t('chart.regions')}</h2>
              </div>
              <RegionBars summary={data} />
            </section>
            <section className="card" aria-label={t('chart.status')}>
              <StatusAndChannels summary={data} />
            </section>
            <section className="card" aria-labelledby="products-title">
              <div className="card-head">
                <h2 id="products-title">{t('chart.topProducts')}</h2>
              </div>
              <TopProducts summary={data} />
            </section>
          </div>
        </div>
      )}
    </>
  )
}
