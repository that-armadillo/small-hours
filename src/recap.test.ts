import { describe, expect, it } from 'vitest'
import { lastWeek, showRecap, weekRecap, weekStart } from './recap'
import type { CompletedSession } from './session/engine'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime()
const s = (id: string, endedAt: number, min: number, categoryId?: string): CompletedSession =>
  ({ id, worldId: 'wanderer', categoryId, startedAt: endedAt - min * 60_000, endedAt, creditedMs: min * 60_000 })
// Wednesday 16 December 2026.
const now = at(2026, 11, 16, 9)

describe('weekly recap', () => {
  it('starts weeks on Monday at local midnight', () => {
    expect(weekStart(now)).toBe(at(2026, 11, 14, 0))
    expect(weekStart(at(2026, 11, 14, 0))).toBe(at(2026, 11, 14, 0))
    expect(weekStart(at(2026, 11, 13, 23))).toBe(at(2026, 11, 7, 0)) // Sunday belongs to the week before
    expect(lastWeek(now)).toEqual({ start: at(2026, 11, 7, 0), end: at(2026, 11, 14, 0) })
  })

  it('keeps weeks a calendar week long across a daylight-saving change', () => {
    // Late March has the switch in many zones; the start must still be a Monday midnight.
    const { start, end } = lastWeek(at(2026, 2, 31))
    expect(new Date(start).getDay()).toBe(1)
    expect(new Date(start).getHours()).toBe(0)
    expect(new Date(end).getDay()).toBe(1)
  })

  it('sums last week per activity, most first, and ignores this week and earlier ones', () => {
    const r = weekRecap([
      s('a', at(2026, 11, 8), 20, 'reading'),
      s('b', at(2026, 11, 13, 22), 30, 'work'),
      s('c', at(2026, 11, 10), 15, 'reading'),
      s('d', at(2026, 11, 9), 5),
      s('this-week', at(2026, 11, 15), 60, 'work'),
      s('older', at(2026, 11, 6), 60, 'work'),
    ], now)
    expect(r).toEqual({
      start: at(2026, 11, 7, 0), end: at(2026, 11, 14, 0), totalMs: 70 * 60_000, sessions: 4,
      byActivity: [{ categoryId: 'reading', ms: 35 * 60_000 }, { categoryId: 'work', ms: 30 * 60_000 }, { categoryId: undefined, ms: 5 * 60_000 }],
    })
  })

  it('has nothing to say about an empty week', () => {
    expect(weekRecap([s('x', at(2026, 11, 15), 10)], now)).toBeUndefined()
  })

  it('stays hidden once dismissed for that week, and comes back the next', () => {
    const r = weekRecap([s('a', at(2026, 11, 8), 20)], now)
    expect(showRecap(r, undefined)).toBe(true)
    expect(showRecap(r, at(2026, 11, 14, 0))).toBe(false)
    expect(showRecap(r, at(2026, 11, 7, 0))).toBe(true)
    expect(showRecap(undefined, undefined)).toBe(false)
  })
})
