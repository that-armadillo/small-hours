import { describe, expect, it } from 'vitest'
import { GEN_VERSION, generateRegion } from './generate'
import { earnedAchievements, statsFor } from './rewards'
import { isSave, newSave, regionFor, regionSeed, reveal } from './save'
import { MOVE_ON_PCT, canMoveOn, moveOn, travel } from './travel'

const explore = (save: ReturnType<typeof newSave>) => {
  let explored = save.explored
  for (let y = 0; y < 64; y += 6) for (let x = 0; x < 64; x += 6) explored = reveal(explored, { x, y })
  return { ...save, explored }
}

describe('regions', () => {
  it('keeps the first region exactly as it was', () => {
    expect(regionSeed(1234, 0)).toBe(1234)
    expect(regionFor(newSave(1234)).pois).toEqual(generateRegion(1234).pois)
  })

  it('generates a different region, with ids that cannot collide', () => {
    const save = newSave(1234)
    const second = regionFor({ ...save, region: 1 })
    expect(second.tiles).not.toEqual(regionFor(save).tiles)
    const ids = new Set(regionFor(save).pois.map((p) => p.id))
    expect(second.pois.length).toBeGreaterThan(0)
    expect(second.pois.every((p) => !ids.has(p.id))).toBe(true)
    expect(regionFor({ ...save, region: 1 })).toBe(second)
  })

  it('rebuilds an old save by its own generator version, and moves it to the current one for its next region', () => {
    const old = { ...explore(newSave(1234)), version: 1 }
    expect(regionFor(old).pois).toEqual(generateRegion(1234, '', 1).pois)
    expect(regionFor(old)).not.toBe(regionFor({ ...old, version: 2 }))
    const next = moveOn(old)
    expect(next.version).toBe(GEN_VERSION)
    expect(regionFor(next).pois).toEqual(generateRegion(regionSeed(1234, 1), 'r1-', GEN_VERSION).pois)
  })

  it('stays closed until enough of the region is explored', () => {
    const save = newSave(1234)
    expect(canMoveOn(save)).toBe(false)
    expect(moveOn(save)).toBe(save)
    expect(canMoveOn(explore(save))).toBe(true)
    expect(MOVE_ON_PCT).toBeGreaterThan(0)
  })

  it('opens once every place is reached, even where no walk can uncover half the map', () => {
    let save = newSave(1788458060)
    const { pois } = regionFor(save)
    const events = pois.map((p, i) => {
      expect(canMoveOn(save)).toBe(false)
      const out = travel({ ...save, destination: p.id }, { id: `s${i}`, creditedMs: 500 * 60_000, endedAt: i })
      save = out.save
      return out.events.includes('The road to a new region is open.')
    })
    expect(statsFor(save).exploredPct).toBeLessThan(MOVE_ON_PCT)
    expect(canMoveOn(save)).toBe(true)
    expect(events.indexOf(true)).toBe(pois.length - 1)
    // "Every door" stays earned after the region is left behind.
    expect(statsFor(moveOn(save))).toMatchObject({ reachedAll: true, reachedHere: 0, regions: 2 })
  })

  it('moves on with journal and spare time intact, and starts the map afresh', () => {
    const base = newSave(1234)
    const poi = regionFor(base).pois[0]
    const reached = explore(travel({ ...base, destination: poi.id }, { id: 'a', creditedMs: 500 * 60_000, endedAt: 1 }).save)
    const out = moveOn({ ...reached, carryMs: 5000, destination: poi.id })
    expect(out.region).toBe(1)
    expect(out.journal).toEqual(reached.journal)
    expect(out.carryMs).toBe(5000)
    expect(out.destination).toBeUndefined()
    expect(out.position).toEqual(regionFor(out).start)
    expect(out.explored.split('1').length).toBeLessThan(reached.explored.split('1').length)
    expect(out.past).toHaveLength(1)
    expect(isSave(out)).toBe(true)
  })

  it('travels in the new region', () => {
    const save = moveOn(explore(newSave(1234)))
    const poi = regionFor(save).pois[0]
    const out = travel({ ...save, destination: poi.id }, { id: 'b', creditedMs: 500 * 60_000, endedAt: 2 }).save
    expect(out.journal?.map((e) => e.poiId)).toEqual([poi.id])
    expect(out.destination).toBeUndefined()
  })

  it('never takes an achievement back when the region changes', () => {
    const before = explore(newSave(1234))
    const after = moveOn(before)
    const had = earnedAchievements(before).map((a) => a.id)
    expect(had).toContain('cartographer')
    const now = earnedAchievements(after).map((a) => a.id)
    for (const id of had) expect(now).toContain(id)
    expect(now).toContain('new-horizons')
    expect(statsFor(after).exploredPct).toBeLessThan(statsFor(before).exploredPct)
  })

  it('rejects malformed region fields', () => {
    const s = newSave(1)
    expect(isSave({ ...s, region: -1 })).toBe(false)
    expect(isSave({ ...s, region: 1.5 })).toBe(false)
    expect(isSave({ ...s, past: [{ pct: 'x' }] })).toBe(false)
    expect(isSave({ ...s, region: 2, past: [] })).toBe(true)
  })
})
