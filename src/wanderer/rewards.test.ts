import { describe, expect, it } from 'vitest'
import { generateRegion } from './generate'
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
  it('every achievement has a unique id', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length)
    expect(generateRegion(7).pois.length).toBeGreaterThan(0)
  })
})
