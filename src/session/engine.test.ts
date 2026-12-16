import { describe, expect, it } from 'vitest'
import { STALE_MS, creditUpTo, creditedMs, finish, isPaused, isStale, pause, reopen, resume, start } from './engine'

const MIN = 60_000
const T0 = 1_700_000_000_000

describe('session engine', () => {
  it('credits only running time across pauses (Phase 1 acceptance)', () => {
    let s = start({ worldId: 'wanderer', categoryId: 'reading', plannedMs: 5 * MIN }, T0)
    s = pause(s, T0 + 3 * MIN)
    expect(creditedMs(s, T0 + 10 * MIN)).toBe(3 * MIN)
    s = resume(s, T0 + 10 * MIN)
    const done = finish(s, T0 + 12 * MIN)
    expect(done.creditedMs).toBe(5 * MIN)
    expect(done.startedAt).toBe(T0)
    expect(done.endedAt).toBe(T0 + 12 * MIN)
  })

  it('keeps crediting past the planned duration', () => {
    const s = start({ worldId: 'w', plannedMs: 10 * MIN }, T0)
    expect(creditedMs(s, T0 + 25 * MIN)).toBe(25 * MIN)
  })

  it('makes pause and resume idempotent', () => {
    let s = start({ worldId: 'w' }, T0)
    s = pause(pause(s, T0 + MIN), T0 + 2 * MIN)
    expect(creditedMs(s, T0 + 5 * MIN)).toBe(MIN)
    s = resume(resume(s, T0 + 3 * MIN), T0 + 4 * MIN)
    expect(s.segments).toHaveLength(2)
  })

  it('never credits negative time when the clock jumps back', () => {
    const s = start({ worldId: 'w' }, T0)
    expect(creditedMs(s, T0 - MIN)).toBe(0)
  })

  it('detects unattended gaps only while running', () => {
    const s = start({ worldId: 'w' }, T0)
    expect(isStale(s, T0 + STALE_MS)).toBe(false)
    expect(isStale(s, T0 + STALE_MS + 1)).toBe(true)
    expect(isStale(pause(s, T0 + MIN), T0 + 60 * MIN)).toBe(false)
  })

  it('caps credited time on recovery, clamped to what actually elapsed', () => {
    let s = start({ worldId: 'w' }, T0)
    s = pause(s, T0 + 10 * MIN)
    s = resume(s, T0 + 20 * MIN)
    const now = T0 + 200 * MIN
    const capped = creditUpTo(s, 25 * MIN, now)
    expect(isPaused(capped)).toBe(true)
    expect(creditedMs(capped, now)).toBe(25 * MIN)
    expect(creditedMs(creditUpTo(s, 5 * MIN, now), now)).toBe(10 * MIN) // can't undo closed segments
    expect(creditedMs(creditUpTo(s, 999 * MIN, now), now)).toBe(190 * MIN) // can't exceed elapsed
  })

  it('reopens a finished session without crediting the time it was ended', () => {
    const s = start({ worldId: 'w' }, T0)
    const done = finish(s, T0 + 5 * MIN)
    const back = reopen(s, done.endedAt, T0 + 7 * MIN)
    expect(isPaused(back)).toBe(false)
    expect(creditedMs(back, T0 + 8 * MIN)).toBe(6 * MIN)
    expect(back.id).toBe(s.id)
  })

  it('reopens a paused session still paused', () => {
    const s = pause(start({ worldId: 'w' }, T0), T0 + 2 * MIN)
    const back = reopen(s, T0 + 4 * MIN, T0 + 6 * MIN)
    expect(isPaused(back)).toBe(true)
    expect(creditedMs(back, T0 + 9 * MIN)).toBe(2 * MIN)
  })
})

describe('until-arrival sessions', () => {
  it('keep the flag through finish, and leave it off otherwise', () => {
    const a = start({ worldId: 'w', plannedMs: 60_000, untilArrival: true }, 0)
    expect(finish(a, 1000).untilArrival).toBe(true)
    expect('untilArrival' in finish(start({ worldId: 'w' }, 0), 1000)).toBe(false)
  })
})
