import { describe, expect, it } from 'vitest'
import { Biome, generateRegion } from './generate'
import type { JournalEntry } from './journal'
import { ACHIEVEMENTS, collected, earnedAchievements, exploredPercent, rewardEvents, statsFor } from './rewards'
import { newSave, regionFor } from './save'
import { travel } from './travel'

const MIN = 60_000
const session = (id: string, mins: number) => ({ id, creditedMs: mins * MIN, endedAt: 1000 })

function reach(seed = 7) {
  const save = newSave(seed)
  const poi = regionFor(save).pois[0]
  const s = travel({ ...save, destination: poi.id }, session('a', 500))
  return { start: save, ...s, poi }
}

describe('rewards', () => {
  it('new save has nothing earned', () => {
    const s = newSave(7)
    expect(collected(s.journal)).toEqual([])
    expect(statsFor(s).reached).toBe(0)
  })
  it('explored percent rounds down and matches the stats', () => {
    const { save } = reach()
    const count = [...save.explored].filter((c) => c === '1').length
    expect(exploredPercent(save.explored)).toBe(Math.floor((100 * count) / 4096))
    expect(statsFor(save).exploredPct).toBe(exploredPercent(save.explored))
  })
  it('arriving gives a keepsake and First steps once', () => {
    const { save, events, poi } = reach()
    expect(events.some((e) => e.startsWith('Keepsake:'))).toBe(true)
    expect(events).toContain('Achievement: First steps.')
    expect(collected(save.journal)).toEqual([poi.type])
  })
  it('re-finishing the same session grants nothing twice', () => {
    const { save } = reach()
    const again = travel(save, session('a', 500))
    expect(again.events).toEqual([])
    expect(again.save).toBe(save)
  })
  it('a second arrival at the same kind of place gives no second keepsake', () => {
    const { start, save } = reach()
    expect(rewardEvents(save, save)).toEqual([])
    expect(earnedAchievements(start).length).toBe(0)
  })
  it('long goals count across regions and seasons, and stop at their target', () => {
    const entry = (i: number, biome: Biome, month: number): JournalEntry => ({
      poiId: `r${i % 3}-poi-${i}`, name: 'x', type: 'inn', biome, at: new Date(2024 + (i % 2), month, 15).getTime(), creditedMs: 1, sessionId: `${i}`,
    })
    const journal = Array.from({ length: 30 }, (_, i) => entry(i, i < 25 ? Biome.Grass : Biome.Hills, i % 4))
    const s = statsFor({ ...newSave(7), journal })
    expect(s).toMatchObject({ reached: 30, atHome: 15, months: 4 })
    const goal = (id: string) => ACHIEVEMENTS.find((a) => a.id === id)!
    expect(goal('well-trodden').earned(s)).toBe(true)
    expect(goal('well-trodden').progress!(s)).toEqual({ have: 25, of: 25 })
    expect(goal('hundred-places').progress!(s)).toEqual({ have: 30, of: 100 })
    expect(goal('at-home').earned(s)).toBe(false)
    expect(goal('round-the-year').progress!(s)).toEqual({ have: 4, of: 12 })
  })
  it('every achievement has a unique id', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length)
    expect(generateRegion(7).pois.length).toBeGreaterThan(0)
  })
})
