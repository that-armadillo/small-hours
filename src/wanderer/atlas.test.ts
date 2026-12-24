import { describe, expect, it } from 'vitest'
import { atlas } from './atlas'
import { regionIndexOf } from './journal'
import { regionFlavour } from './generate'
import type { JournalEntry } from './journal'
import { MINI_WORLD, drawMiniMap } from './mapRender'
import { newSave, regionFor, regionSeed } from './save'

const entry = (poiId: string, type: JournalEntry['type'], at: number): JournalEntry =>
  ({ poiId, name: poiId, type, biome: 1, at, creditedMs: 60_000, sessionId: `s-${poiId}` })

describe('region atlas', () => {
  it('reads the region index from a journal id', () => {
    expect(regionIndexOf('poi-3-4')).toBe(0)
    expect(regionIndexOf('r12-poi-3-4')).toBe(12)
  })

  it('lists the current region first, then past ones newest first, with names from the seed', () => {
    const save = {
      ...newSave(99),
      region: 2,
      past: [{ pct: 51, found: 7, places: 10 }, { pct: 60, found: 10, places: 10 }],
      journal: [
        entry('poi-1-1', 'village', 1),
        entry('poi-2-2', 'village', 2), // second village: no new keepsake
        entry('r1-poi-1-1', 'cave', 3),
        entry('r2-poi-5-5', 'inn', 4),
      ],
    }
    const list = atlas(save)
    expect(list.map((r) => [r.index, r.current])).toEqual([[2, true], [1, false], [0, false]])
    expect(list[2]).toMatchObject({ name: regionFlavour(regionSeed(99, 0)).name, pct: 51, found: 7, places: 10, reached: 2, keepsakes: ['village'] })
    expect(list[1]).toMatchObject({ pct: 60, reached: 1, keepsakes: ['cave'] })
    expect(list[0]).toMatchObject({ reached: 1, keepsakes: ['inn'] })
  })

  it('has just the current region on a new save', () => {
    const list = atlas(newSave(7))
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ index: 0, current: true, reached: 0, keepsakes: [] })
    expect(list[0].explored).toBeDefined()
    expect(list[0].position).toBeDefined()
  })

  it('draws a deterministic miniature map for both current and past regions', () => {
    const save = newSave(42)
    const region = regionFor(save)
    const calls: number[] = []
    const ctx = {
      fillStyle: '',
      globalAlpha: 1,
      fillRect: (x: number, y: number, w: number, h: number) => {
        calls.push(x, y, w, h)
      },
    } as unknown as CanvasRenderingContext2D

    drawMiniMap(ctx, region, { explored: save.explored, reachedIds: [region.pois[0].id], position: save.position })
    expect(calls.length).toBeGreaterThan(0)
    expect(MINI_WORLD).toBe(128)

    calls.length = 0
    drawMiniMap(ctx, region, { reachedIds: [region.pois[0].id] })
    expect(calls.length).toBeGreaterThan(0)
  })
})
