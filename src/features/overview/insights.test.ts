import { describe, expect, it } from 'vitest'
import { createI18n } from '../../i18n/context'
import { createDb } from '../../mocks/db'
import { generateDataset } from '../../mocks/generate'
import { insights } from './insights'

const db = createDb(generateDataset())
const i18n = createI18n('en')

describe('insights', () => {
  it('says what changed, why, and what comes next', () => {
    const list = insights(i18n, db.summary({ period: '12m' }))
    expect(list.map((i) => i.kind)).toEqual(['driver', 'volume', 'cancellations', 'forecast'])
    expect(list[0].text).toMatch(/^North America accounts for \+\$[\d.]+K of the \+\$[\d.]+K change\.$/)
    expect(list[1].tone).toBe('good')
  })

  it('names the unusual bucket when there is one', () => {
    const s = db.summary({ period: '30d' })
    const list = insights(i18n, s)
    expect(s.anomalies.length).toBeGreaterThan(0)
    expect(list.find((i) => i.kind === 'anomaly')?.text).toMatch(/came in [+-][\d.]+% against/)
  })

  it('breaks the change down by channel when a region is filtered', () => {
    const list = insights(i18n, db.summary({ period: '12m', region: 'eu' }))
    expect(list[0].text).toMatch(/^(Web|Mobile app|Marketplace) accounts for/)
  })

  it('explains a missing forecast and skips the breakdown without a previous period', () => {
    expect(insights(i18n, db.summary({ period: '30d', channel: 'mobile' })).at(-1)!.text).toMatch(
      /^Too few orders/,
    )
    expect(insights(i18n, db.summary({ period: '24m' })).map((i) => i.kind)).toEqual(['forecast'])
  })
})
