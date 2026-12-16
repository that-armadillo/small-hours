import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, normalizePrefs } from './prefs'

describe('normalizePrefs', () => {
  it('fills every field of an empty or broken value with its default', () => {
    expect(normalizePrefs(undefined)).toEqual(DEFAULT_PREFS)
    expect(normalizePrefs({ arrivalAlert: 'yes', volume: { master: 3, ambience: -1, footsteps: 'loud' } })).toEqual({
      ...DEFAULT_PREFS,
      volume: { master: 1, ambience: 0, footsteps: 1 },
    })
  })

  it('keeps an opted-in arrival alert', () => {
    expect(normalizePrefs({ arrivalAlert: true }).arrivalAlert).toBe(true)
  })
})
