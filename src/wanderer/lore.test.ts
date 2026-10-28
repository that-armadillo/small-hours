import { describe, expect, it } from 'vitest'
import { generateRegion } from './generate'
import { tale } from './lore'
import { KEEPSAKES } from './rewards'

describe('place lore', () => {
  it('gives every kind of place a line, the same each time', () => {
    for (const type of Object.keys(KEEPSAKES) as (keyof typeof KEEPSAKES)[]) {
      const line = tale(type, 'poi-12-34')
      expect(line.length).toBeGreaterThan(0)
      expect(tale(type, 'poi-12-34')).toBe(line)
    }
  })

  it('varies between places of one kind', () => {
    const lines = new Set(Array.from({ length: 40 }, (_, i) => tale('cave', `poi-${i}-${i * 3}`)))
    expect(lines.size).toBeGreaterThan(1)
  })

  it('uses both name shapes across regions', () => {
    const names = Array.from({ length: 30 }, (_, i) => generateRegion((i + 1) * 7919).pois.map((p) => p.name)).flat()
    expect(names.some((n) => n.startsWith('The '))).toBe(true)
    expect(names.some((n) => n.includes(' of the '))).toBe(true)
  })
})
