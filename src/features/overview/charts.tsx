import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Granularity, Summary } from '../../api/types'
import { useI18n } from '../../i18n/context'

const AXIS = { fill: 'var(--text-secondary)', fontSize: 12 }
const TOOLTIP = {
  contentStyle: {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    color: 'var(--text)',
  },
  labelStyle: { color: 'var(--text)', fontWeight: 600 },
  itemStyle: { color: 'var(--text)' },
}

export function RevenueChart({
  data,
  granularity,
}: {
  data: Summary['revenueSeries']
  granularity: Granularity
}) {
  const { t, fmt } = useI18n()
  const tick = granularity === 'month' ? fmt.month : fmt.day
  const peak = data.reduce((best, point) => (point.revenue > best.revenue ? point : best), data[0])
  const summary = t('chart.revenueSummary', {
    from: fmt.date(data[0].date),
    to: fmt.date(data[data.length - 1].date),
    max: fmt.currency(peak.revenue),
    peak: fmt.date(peak.date),
  })

  return (
    <figure className="chart">
      <div role="img" aria-label={summary} className="chart-plot">
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis dataKey="date" tickFormatter={tick} tick={AXIS} stroke="var(--axis)" minTickGap={24} />
            <YAxis
              tickFormatter={fmt.compactCurrency}
              tick={AXIS}
              stroke="var(--axis)"
              width={64}
              axisLine={false}
            />
            <Tooltip
              {...TOOLTIP}
              cursor={{ stroke: 'var(--axis)' }}
              labelFormatter={(label) => fmt.date(String(label))}
              formatter={(value) => [fmt.currency(Number(value)), t('col.revenue')]}
            />
            <Line
              type="monotone"
              dataKey="revenue"
              stroke="var(--series-1)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTableToggle
        title={t('chart.revenue')}
        headers={[t('col.period'), t('col.revenue'), t('col.orders')]}
        rows={data.map((p) => [tick(p.date), fmt.currency(p.revenue), fmt.number(p.orders)])}
      />
    </figure>
  )
}

export function RegionChart({ data }: { data: Summary['revenueByRegion'] }) {
  const { t, fmt } = useI18n()
  const rows = data.map((r) => ({ ...r, label: t(`region.${r.region}`) }))
  const summary = rows[0]
    ? t('chart.regionsSummary', { region: rows[0].label, value: fmt.currency(rows[0].revenue) })
    : ''

  return (
    <figure className="chart">
      <div role="img" aria-label={summary} className="chart-plot">
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 8 }}>
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="label"
              tick={AXIS}
              stroke="var(--axis)"
              width={150}
              tickLine={false}
            />
            <Tooltip
              {...TOOLTIP}
              cursor={{ fill: 'var(--hover)' }}
              formatter={(value) => [fmt.currency(Number(value)), t('col.revenue')]}
            />
            <Bar
              dataKey="revenue"
              fill="var(--series-1)"
              radius={[0, 4, 4, 0]}
              barSize={18}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="revenue"
                position="right"
                formatter={(value) => fmt.compactCurrency(Number(value))}
                fill="var(--text-secondary)"
                fontSize={12}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTableToggle
        title={t('chart.regions')}
        headers={[t('col.region'), t('col.revenue'), t('col.orders')]}
        rows={rows.map((r) => [r.label, fmt.currency(r.revenue), fmt.number(r.orders)])}
      />
    </figure>
  )
}

/** Every chart has a table view: screen readers, exact numbers, copy and paste. */
function DataTableToggle({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  const { t } = useI18n()
  return (
    <details className="chart-table">
      <summary>{t('chart.table')}</summary>
      <div className="table-wrap" role="region" aria-label={title} tabIndex={0}>
        <table>
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th key={h} scope="col" className={i > 0 ? 'num' : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]}>
                {row.map((cell, i) => (
                  <td key={i} className={i > 0 ? 'num' : undefined}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
