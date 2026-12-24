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

it('keeps a chosen sky, and follows the real one otherwise', () => {
  expect(normalizePrefs({ sky: 'fast' }).sky).toBe('fast')
  expect(normalizePrefs({ sky: 'purple' }).sky).toBe('real')
})

describe('recap dismissal', () => {
  it('keeps a dismissed week and drops anything else', () => {
    expect(normalizePrefs({ recapDismissed: 1_700_000_000_000 }).recapDismissed).toBe(1_700_000_000_000)
    expect('recapDismissed' in normalizePrefs({ recapDismissed: 'last week' })).toBe(false)
  })
})

describe('backup times', () => {
  it('keeps good ones and drops anything else', () => {
    expect(normalizePrefs({ lastExportAt: 5, backupDismissedAt: 'x' })).toEqual({ ...DEFAULT_PREFS, lastExportAt: 5 })
  })
})
