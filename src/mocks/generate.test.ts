import { describe, expect, it } from 'vitest'
import { DATA_END, DATA_START, generateDataset } from './generate'

describe('generateDataset', () => {
  const data = generateDataset()

  it('is deterministic for a seed', () => {
    const again = generateDataset()
    expect(again.orders.length).toBe(data.orders.length)
    expect(again.orders.at(-1)).toEqual(data.orders.at(-1))
    expect(generateDataset(7).orders.length).not.toBe(data.orders.length)
  })

  it('has about 5,000 orders across 24 months', () => {
    expect(data.orders.length).toBeGreaterThan(4500)
    expect(data.orders.length).toBeLessThan(5500)
    expect(data.orders[0].date).toBe(DATA_START)
    expect(data.orders.at(-1)?.date).toBe(DATA_END)
    expect(data.customers).toHaveLength(900)
    expect(data.products).toHaveLength(50)
  })

  it('keeps totals consistent with the items', () => {
    for (const order of data.orders) {
      const sum = order.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0)
      expect(order.total).toBeCloseTo(sum, 2)
      expect(order.items.length).toBeGreaterThan(0)
    }
  })

  it('gives unique ids and emails on reserved domains', () => {
    expect(new Set(data.orders.map((o) => o.id)).size).toBe(data.orders.length)
    expect(new Set(data.customers.map((c) => c.name)).size).toBe(data.customers.length)
    expect(data.customers.every((c) => c.email.endsWith('@example.com'))).toBe(true)
  })

  it('has a holiday peak: November beats February', () => {
    const count = (month: string) => data.orders.filter((o) => o.date.startsWith(month)).length
    expect(count('2025-11')).toBeGreaterThan(count('2026-02') * 1.4)
  })
})
