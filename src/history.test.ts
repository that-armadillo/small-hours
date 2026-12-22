import { describe, expect, it } from 'vitest'
import { byDay, dayLabel, dayStart, filterSessions, lastDays } from './history'
import type { CompletedSession } from './session/engine'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime()
const s = (id: string, endedAt: number, min: number): CompletedSession => ({ id, worldId: 'wanderer', startedAt: endedAt - min * 60_000, endedAt, creditedMs: min * 60_000 })
const now = at(2026, 10, 18, 9)

describe('history', () => {
  it('sums the last seven calendar days, today last, and ignores older sessions', () => {
    const days = lastDays([s('a', at(2026, 10, 18, 8), 10), s('b', at(2026, 10, 18, 1), 5), s('c', at(2026, 10, 12), 20), s('d', at(2026, 10, 11), 99)], now)
    expect(days).toHaveLength(7)
    expect(days[6]).toEqual({ start: dayStart(now), ms: 15 * 60_000 })
    expect(days[0]).toEqual({ start: at(2026, 10, 12, 0), ms: 20 * 60_000 })
    expect(days.reduce((t, d) => t + d.ms, 0)).toBe(35 * 60_000)
  })

  it('groups sessions by day, newest first', () => {
    const groups = byDay([s('a', at(2026, 10, 16), 5), s('b', at(2026, 10, 18, 8), 5), s('c', at(2026, 10, 18, 7), 5)])
    expect(groups.map((g) => g.sessions.map((x) => x.id))).toEqual([['b', 'c'], ['a']])
  })

  it('names today and yesterday', () => {
    expect(dayLabel(dayStart(now), now)).toBe('Today')
    expect(dayLabel(at(2026, 10, 17, 0), now)).toBe('Yesterday')
    expect(dayLabel(at(2026, 10, 10, 0), now)).not.toMatch(/Today|Yesterday/)
  })
})

describe('filterSessions', () => {
  const list = [
    { ...s('a', now, 5), categoryId: 'reading', description: 'Chapter Three' },
    { ...s('b', now, 5), categoryId: 'work' },
    s('c', now, 5),
  ]
  const name = (id?: string) => (id === 'reading' ? 'Reading' : id === 'work' ? 'Work' : 'No activity')
  const ids = (categoryId: string | undefined | null, text = '') => filterSessions(list, { categoryId, text }, name).map((x) => x.id)
  it('filters by activity, with "none" distinct from "any"', () => {
    expect(ids(null)).toEqual(['a', 'b', 'c'])
    expect(ids('work')).toEqual(['b'])
    expect(ids(undefined)).toEqual(['c'])
  })
  it('matches every word in the note or activity, ignoring case', () => {
    expect(ids(null, ' three reading ')).toEqual(['a'])
    expect(ids('work', 'three')).toEqual([])
  })
})
