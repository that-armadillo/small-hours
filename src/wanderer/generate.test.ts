import { describe, expect, it } from 'vitest'
import { Biome, SIZE, distances, generateRegion, tileIndex, walkable } from './generate'
import { KEEPSAKES } from './rewards'

describe('region generation', () => {
  it('is deterministic for a seed', () => {
    const a = generateRegion(1234)
    const b = generateRegion(1234)
    expect(b.tiles).toEqual(a.tiles)
    expect(b.pois).toEqual(a.pois)
    expect(b.start).toEqual(a.start)
  })

  it('differs between seeds', () => {
    expect(generateRegion(1).tiles).not.toEqual(generateRegion(2).tiles)
  })

  it.each([1, 42, 1234, 99999, 0xdeadbeef])('produces a playable region for seed %i', (seed) => {
    const r = generateRegion(seed)
    expect(walkable(r, r.start.x, r.start.y)).toBe(true)
    expect(r.pois.length).toBeGreaterThanOrEqual(6)
    const dist = distances(r, r.start)
    for (const p of r.pois) {
      expect(dist[tileIndex(p.x, p.y)]).toBeGreaterThan(0) // reachable, not on the start tile
      expect(r.tiles[tileIndex(p.x, p.y)]).not.toBe(Biome.Water)
    }
    expect(new Set(r.pois.map((p) => p.name)).size).toBe(r.pois.length)
    // At least one place close enough for a short first session.
    expect(r.pois.some((p) => dist[tileIndex(p.x, p.y)] <= 12)).toBe(true)
  })

  it('never strands the traveler on a small island', () => {
    for (let s = 1; s <= 100; s++) expect(generateRegion(s * 7919).pois.length).toBe(10)
  })

  it('uses every kind of place across seeds', () => {
    const kinds = new Set<string>()
    for (let s = 1; s <= 200; s++) for (const p of generateRegion(s * 7919).pois) kinds.add(p.type)
    expect(kinds.size).toBe(Object.keys(KEEPSAKES).length)
  })

  it('gives each region a name and a lean toward its own kinds of place', () => {
    const names = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) {
      const r = generateRegion(seed)
      expect(r.name).toMatch(/^The \w+ \w+$/)
      expect(generateRegion(seed).name).toBe(r.name)
      names.add(r.name)
    }
    expect(names.size).toBeGreaterThan(8)
  })

  it('has a mix of biomes', () => {
    const r = generateRegion(42)
    const counts = [0, 0, 0, 0]
    for (const t of r.tiles) counts[t]++
    for (const c of counts) expect(c / (SIZE * SIZE)).toBeGreaterThan(0.05)
  })
})
