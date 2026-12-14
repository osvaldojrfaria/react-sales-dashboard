import { describe, expect, it } from 'vitest'
import { createI18n } from '../i18n/context'
import { en, pt } from '../i18n/messages'
import { toCsv } from './csv'
import { addDays, addMonths, daysBetween, isIsoDate } from './dates'

describe('toCsv', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['x,y', 'say "hi"'],
          ['line\nbreak', 3],
        ],
      ),
    ).toBe('a,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",3\r\n')
  })

  it('neutralizes spreadsheet formulas', () => {
    expect(toCsv(['a'], [['=HYPERLINK("x")'], ['-2+3'], ['@SUM(A1)'], [-5]])).toBe(
      'a\r\n"\'=HYPERLINK(""x"")"\r\n\'-2+3\r\n\'@SUM(A1)\r\n-5\r\n',
    )
  })
})

describe('dates', () => {
  it('does UTC calendar math', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(addMonths('2026-11-30', -12)).toBe('2025-11-30')
    expect(daysBetween('2024-12-01', '2026-11-30')).toBe(729)
    expect(isIsoDate('2026-02-28')).toBe(true)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('20260230')).toBe(false)
  })
})

describe('i18n', () => {
  it('has every English key in Portuguese', () => {
    expect(Object.keys(pt).sort()).toEqual(Object.keys(en).sort())
  })

  it('interpolates and formats per locale', () => {
    const english = createI18n('en')
    const portuguese = createI18n('pt')
    expect(english.t('pager.status', { page: 2, pages: 9 })).toBe('Page 2 of 9')
    expect(english.t('pager.status')).toBe('Page {page} of {pages}')
    expect(english.fmt.currency(1234.5)).toBe('$1,234.50')
    expect(portuguese.fmt.currency(1234.5)).toMatch(/^US\$\s1\.234,50$/)
    expect(english.fmt.change(0.123)).toBe('+12.3%')
    expect(portuguese.fmt.date('2026-11-30')).toMatch(/30 de nov\.? de 2026/)
    expect(english.fmt.month('2025-12-01')).toBe('Dec 25')
    expect(portuguese.fmt.month('2025-12-01')).toBe('dez/25')
  })
})
