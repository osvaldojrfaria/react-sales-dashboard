import { describe, expect, it } from 'vitest'
import { en, pt } from '../i18n/messages'
import { ask, askUrl } from './ask'

describe('ask', () => {
  it('reads filters and a period in English', () => {
    expect(ask('cancelled orders in Europe last quarter')).toEqual({
      page: 'orders',
      region: 'eu',
      status: 'cancelled',
      from: '2026-07-01',
      to: '2026-09-30',
    })
  })

  it('reads Portuguese with or without accents', () => {
    const expected = { page: 'overview', channel: 'mobile', from: '2026-03-01', to: '2026-03-31' }
    expect(ask('Receita do app em março')).toEqual(expected)
    expect(ask('receita do app em marco')).toEqual(expected)
  })

  it('maps a preset range to the preset, for the overview to highlight', () => {
    expect(ask('revenue last 12 months')).toMatchObject({ period: '12m', from: '2025-12-01' })
    expect(ask('vendas nos últimos 30 dias')).toMatchObject({ period: '30d' })
    expect(ask('last 3 months')).toEqual({ page: 'overview', from: '2026-08-31', to: '2026-11-30' })
  })

  it('tells a comparison with last year from a date range of last year', () => {
    expect(ask('sales in Asia vs last year')).toEqual({ page: 'overview', region: 'apac', compare: 'year' })
    expect(ask('receita na comparação anual, últimas 13 semanas')).toMatchObject({
      compare: 'year',
      period: '13w',
    })
    expect(ask('orders last year')).toMatchObject({ from: '2025-01-01', to: '2025-12-31' })
  })

  it('reads years, quarters, months and the holiday season, within the data', () => {
    expect(ask('Q1 2025')).toMatchObject({ from: '2025-01-01', to: '2025-03-31' })
    expect(ask('2º trimestre de 2026')).toMatchObject({ from: '2026-04-01', to: '2026-06-30' })
    expect(ask('december')).toMatchObject({ from: '2025-12-01', to: '2025-12-31' })
    expect(ask('holidays 2025')).toMatchObject({ from: '2025-11-01', to: '2025-12-31' })
    expect(ask('black friday')).toMatchObject({ from: '2026-11-01', to: '2026-11-30' })
    // 2024 starts before the data: the range is clamped to its first day.
    expect(ask('revenue 2024')).toMatchObject({ from: '2024-12-01', to: '2024-12-31' })
    expect(ask('revenue 2023')).toBeNull()
  })

  it('sends customer questions to the customer list', () => {
    expect(ask('business customers at risk in Latin America')).toEqual({
      page: 'customers',
      region: 'latam',
      segment: 'business',
      activity: 'atRisk',
    })
    expect(ask('clientes inativos')).toEqual({ page: 'customers', activity: 'lapsed' })
    // The customer list has no date filter, so a date alone is not an answer there.
    expect(ask('customers last month')).toBeNull()
  })

  it('sorts the biggest orders first', () => {
    const asked = ask('maiores pedidos do marketplace este mês')!
    expect(asked).toEqual({
      page: 'orders',
      channel: 'marketplace',
      biggest: true,
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(askUrl(asked)).toBe(
      '/orders?channel=marketplace&from=2026-11-01&to=2026-11-30&sort=total&dir=desc',
    )
  })

  it('builds the URL for each page', () => {
    expect(askUrl(ask('revenue in Europe last 12 months vs last year')!)).toBe(
      '/?region=eu&period=12m&compare=year',
    )
    expect(askUrl(ask('revenue in March 2026')!)).toBe('/?from=2026-03-01&to=2026-03-31')
    expect(askUrl(ask('active consumers')!)).toBe('/customers?segment=consumer&activity=active')
  })

  it('understands the examples the palette suggests, in both languages', () => {
    for (const messages of [en, pt]) {
      expect(ask(messages['ask.example1'])).toEqual({ page: 'overview', region: 'eu', compare: 'year' })
      expect(ask(messages['ask.example2'])).toMatchObject({
        page: 'orders',
        status: 'cancelled',
        from: '2026-07-01',
      })
      expect(ask(messages['ask.example3'])).toEqual({
        page: 'customers',
        segment: 'business',
        activity: 'atRisk',
      })
    }
  })

  it('ignores what it does not know and plain page names', () => {
    expect(ask('hello there')).toBeNull()
    expect(ask('orders')).toBeNull()
    // Products have no page of their own: no answer beats a wrong one.
    expect(ask('top products')).toBeNull()
    expect(ask('')).toBeNull()
    // "may" and "mar" are words before they are months.
    expect(ask('may I see orders')).toBeNull()
  })
})
