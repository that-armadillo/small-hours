import { describe, expect, it } from 'vitest'
import { type PoiType, generateRegion } from './generate'
import { tale, wayside } from './lore'
import { KEEPSAKES } from './rewards'

describe('place lore', () => {
  it('gives every kind of place a line, the same each time', () => {
    for (const type of Object.keys(KEEPSAKES) as (keyof typeof KEEPSAKES)[]) {
      const line = tale(type, 'poi-12-34')
      expect(line.length).toBeGreaterThan(0)
      expect(tale(type, 'poi-12-34')).toBe(line)
    }
  })

  it('has a line for every place in many regions, with and without the country', () => {
    for (let i = 1; i <= 30; i++) {
      const r = generateRegion(i * 104_729)
      for (const p of r.pois) {
        expect(tale(p.type, p.id, r.character)).toEqual(expect.any(String))
        expect(tale(p.type, p.id)).toEqual(expect.any(String))
      }
    }
  })

  it('varies between places of one kind', () => {
    const lines = new Set(Array.from({ length: 40 }, (_, i) => tale('cave', `poi-${i}-${i * 3}`)))
    expect(lines.size).toBeGreaterThan(1)
  })

  it('mixes in a line about the country, and only when a character is given', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `poi-${i}-${i * 5}`)
    const plain = ids.map((id) => tale('cave', id))
    const flavoured = ids.map((id) => tale('cave', id, 'Heights'))
    expect(flavoured.filter((l, i) => l !== plain[i]).length).toBeGreaterThan(5)
    expect(ids.map((id) => tale('cave', id))).toEqual(plain)
    expect(ids.map((id) => tale('cave', id, 'Heights'))).toEqual(flavoured)
  })

  it('uses both name shapes across regions', () => {
    const names = Array.from({ length: 30 }, (_, i) => generateRegion((i + 1) * 7919).pois.map((p) => p.name)).flat()
    expect(names.some((n) => n.startsWith('The '))).toBe(true)
    expect(names.some((n) => n.includes(' of the '))).toBe(true)
  })
})

describe('wayside happenings', () => {
  it('are the same every time for the same arrival, and only for some arrivals', () => {
    let some = 0
    for (let i = 0; i < 200; i++) {
      const line = wayside(`session-${i}`, `poi-${i % 7}-3`)
      expect(wayside(`session-${i}`, `poi-${i % 7}-3`)).toBe(line)
      if (line) some++
    }
    expect(some).toBeGreaterThan(40)
    expect(some).toBeLessThan(120)
  })

  it('have lore for every kind of place, old and new', () => {
    for (const type of Object.keys(KEEPSAKES) as PoiType[]) expect(tale(type, 'poi-1-2')).toBeTruthy()
  })
})
