import { describe, expect, it } from 'vitest'
import { STORE_VERSION } from './migrate'
import { DEFAULT_PREFS, SOUND_ON } from './prefs'
import { exportFilename, exportSave, parseSave } from './saveFile'

const data = {
  categories: [{ id: 'focus', name: 'Focus' }],
  sessions: [{ id: 's1', worldId: 'wanderer', startedAt: 1, endedAt: 2, creditedMs: 60_000 }],
  worldSaves: { wanderer: { seed: 1, anything: 'opaque' } },
  prefs: { motion: 'reduce' as const, categoryId: 'focus', duration: 25 as const, volume: { master: 0.5, ambience: 0.3, footsteps: 0 }, arrivalAlert: true, sky: 'fast' as const },
}

describe('save file', () => {
  it('round-trips through export and parse', () => {
    expect(parseSave(exportSave(data, 0))).toEqual({ data })
  })

  it('falls back to default prefs for an older file without them', () => {
    const { prefs: _prefs, ...old } = data
    const text = JSON.stringify({ app: 'small-hours', version: 2, data: old })
    expect(parseSave(text)).toEqual({ data: { ...old, prefs: DEFAULT_PREFS } })
  })

  it('carries the sound switch of a v4 file over as volume', () => {
    const { prefs, ...rest } = data
    const { volume: _, ...oldPrefs } = prefs
    const text = JSON.stringify({ app: 'small-hours', version: 4, data: { ...rest, sound: true, prefs: oldPrefs } })
    expect(parseSave(text)).toEqual({ data: { ...rest, prefs: { ...oldPrefs, volume: { ...DEFAULT_PREFS.volume, master: SOUND_ON } } } })
  })

  it('leaves out a session in progress', () => {
    const withActive = { ...data, active: { id: 'a' } }
    expect(exportSave(withActive, 0)).not.toContain('"active"')
  })

  it('names the file by date', () => {
    expect(exportFilename(Date.UTC(2026, 9, 22))).toBe('small-hours-2026-10-22.json')
  })

  it('rejects files that are not saves, without throwing', () => {
    for (const text of ['nope', '[]', '{}', JSON.stringify({ app: 'other', version: 2, data }), JSON.stringify({ app: 'small-hours', version: 2 })]) {
      expect(parseSave(text)).toHaveProperty('error')
    }
  })

  it('rejects a save from a newer version', () => {
    const newer = JSON.stringify({ app: 'small-hours', version: STORE_VERSION + 1, data })
    expect(parseSave(newer)).toMatchObject({ error: expect.stringContaining('newer') })
  })

  it('rejects damaged data', () => {
    const bad = JSON.stringify({ app: 'small-hours', version: STORE_VERSION, data: { ...data, sessions: [{ id: 's1' }] } })
    expect(parseSave(bad)).toHaveProperty('error')
  })

  it('migrates an older save', () => {
    // A v1 file had no volume; with no sound switch either, it comes in silent.
    const old = JSON.stringify({ app: 'small-hours', version: 1, data })
    expect(parseSave(old)).toEqual({ data: { ...data, prefs: { ...data.prefs, volume: { ...data.prefs.volume, master: 0 } } } })
  })
})
