import { describe, expect, it } from 'vitest'
import { STORE_VERSION, migrate } from './migrate'
import { DEFAULT_PREFS, SOUND_ON } from './prefs'

const v1 = {
  categories: [{ id: 'focus', name: 'Focus' }],
  sessions: [{ id: 's1', worldId: 'wanderer', startedAt: 1, endedAt: 2, creditedMs: 60_000 }],
  active: undefined,
  worldSaves: { wanderer: { seed: 1, anything: 'opaque' } },
}

describe('migrate', () => {
  it('carries a v1 blob to the current version without losing data', () => {
    expect(STORE_VERSION).toBe(5)
    expect(migrate(v1, 1)).toEqual({ ...v1, prefs: DEFAULT_PREFS })
  })

  it('adds default prefs to a v2 blob and keeps valid ones', () => {
    expect(migrate(v1, 2)).toEqual({ ...v1, prefs: DEFAULT_PREFS })
    const chosen = { ...v1, prefs: { motion: 'reduce', categoryId: 'focus', duration: 25 } }
    expect(migrate(chosen, 2)).toEqual({ ...v1, prefs: { ...chosen.prefs, volume: DEFAULT_PREFS.volume } })
  })

  it('repairs bad prefs field by field', () => {
    const bad = { ...v1, prefs: { motion: 'sideways', categoryId: 7, duration: 12 } }
    expect(migrate(bad, 2)).toEqual({ ...v1, prefs: DEFAULT_PREFS })
  })

  it('keeps a v3 blob as it is, archived categories included', () => {
    const v3 = { ...v1, categories: [...v1.categories, { id: 'old', name: 'Old', archived: true }], prefs: DEFAULT_PREFS }
    expect(migrate(v3, 3)).toEqual(v3)
  })

  it('turns the v4 sound switch into a master volume', () => {
    const { volume: _, ...oldPrefs } = DEFAULT_PREFS
    const on = { ...v1, sound: true, prefs: { ...oldPrefs, motion: 'reduce' } }
    expect(migrate(on, 4)).toEqual({ ...v1, prefs: { ...DEFAULT_PREFS, motion: 'reduce', volume: { ...DEFAULT_PREFS.volume, master: SOUND_ON } } })
    expect(migrate({ ...v1, sound: false, prefs: oldPrefs }, 4)).toEqual({ ...v1, prefs: DEFAULT_PREFS })
    expect(migrate({ ...v1, prefs: oldPrefs }, 4)).toEqual({ ...v1, prefs: DEFAULT_PREFS })
  })

  it('leaves a current-version blob untouched', () => {
    const current = { ...v1, prefs: DEFAULT_PREFS }
    expect(migrate(current, STORE_VERSION)).toEqual(current)
  })

  it('passes unreadable input through instead of throwing', () => {
    expect(migrate(undefined, 1)).toBeUndefined()
    expect(migrate('nope', 1)).toBe('nope')
  })
})
