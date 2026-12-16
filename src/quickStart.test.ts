import { describe, expect, it } from 'vitest'
import { describeStart, goalMinutes, sameAsLast } from './quickStart'

const cats = [{ id: 'reading', name: 'Reading' }, { id: 'old', name: 'Old', archived: true }]
const session = (over: object) => ({ id: 's', worldId: 'w', startedAt: 0, endedAt: 1, creditedMs: 1, ...over })
const ready = { allowed: true, goalMs: 7.5 * 60_000 }

describe('sameAsLast', () => {
  it('is absent with no session in this world, or when the world cannot start', () => {
    expect(sameAsLast('w', ready, [], cats)).toBeUndefined()
    expect(sameAsLast('w', ready, [session({ worldId: 'other' })], cats)).toBeUndefined()
    expect(sameAsLast('w', { allowed: false }, [session({})], cats)).toBeUndefined()
  })

  it('repeats the last activity and fixed length', () => {
    expect(sameAsLast('w', ready, [session({ categoryId: 'reading', plannedMs: 25 * 60_000 })], cats)).toEqual({
      worldId: 'w', categoryId: 'reading', plannedMs: 25 * 60_000,
    })
  })

  it('uses the latest session, and open-ended stays open-ended', () => {
    const list = [session({ plannedMs: 60_000 }), session({ id: 't' })]
    expect(sameAsLast('w', ready, list, cats)).toEqual({ worldId: 'w', categoryId: undefined, plannedMs: undefined })
  })

  it('turns "until I arrive" into the trip left now', () => {
    expect(sameAsLast('w', ready, [session({ untilArrival: true, plannedMs: 3 * 60_000 })], cats)).toEqual({
      worldId: 'w', categoryId: undefined, plannedMs: 8 * 60_000, untilArrival: true,
    })
  })

  it('drops an archived or missing activity', () => {
    expect(sameAsLast('w', ready, [session({ categoryId: 'old' })], cats)?.categoryId).toBeUndefined()
    expect(sameAsLast('w', ready, [session({ categoryId: 'gone' })], cats)?.categoryId).toBeUndefined()
  })
})

describe('describeStart', () => {
  const name = (id?: string) => cats.find((c) => c.id === id)?.name ?? 'No activity'
  it('says activity and length', () => {
    expect(describeStart({ worldId: 'w', categoryId: 'reading', plannedMs: 25 * 60_000 }, name)).toBe('Reading · 25 min')
    expect(describeStart({ worldId: 'w', untilArrival: true, plannedMs: 60_000 }, name)).toBe('No activity · until I arrive')
    expect(describeStart({ worldId: 'w' }, name)).toBe('No activity · open-ended')
  })
  it('rounds the goal up to whole minutes', () => {
    expect(goalMinutes(1)).toBe(1)
    expect(goalMinutes(61_000)).toBe(2)
  })
})
