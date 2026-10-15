import { describe, expect, it } from 'vitest'
import { STORE_VERSION, migrate } from './migrate'

const v1 = {
  categories: [{ id: 'focus', name: 'Focus' }],
  sessions: [{ id: 's1', worldId: 'wanderer', startedAt: 1, endedAt: 2, creditedMs: 60_000 }],
  active: undefined,
  worldSaves: { wanderer: { seed: 1, anything: 'opaque' } },
}

describe('migrate', () => {
  it('carries a v1 blob to the current version without losing data', () => {
    expect(STORE_VERSION).toBe(2)
    expect(migrate(v1, 1)).toEqual(v1)
  })

  it('leaves a current-version blob untouched', () => {
    expect(migrate(v1, STORE_VERSION)).toEqual(v1)
  })

  it('passes unreadable input through instead of throwing', () => {
    expect(migrate(undefined, 1)).toBeUndefined()
    expect(migrate('nope', 1)).toBe('nope')
  })
})
