import { describe, expect, it } from 'vitest'
import { BACKUP_QUIET_MS, BACKUP_SESSIONS, backupDue, unsavedSessions } from './backup'

const now = 1_800_000_000_000
const sessions = (n: number, endedAt = now - 1000) =>
  Array.from({ length: n }, (_, i) => ({ id: String(i), worldId: 'wanderer', startedAt: 0, endedAt, creditedMs: 1 }))

describe('backupDue', () => {
  it('waits for enough sessions', () => {
    expect(backupDue(sessions(BACKUP_SESSIONS - 1), {}, now)).toBe(false)
    expect(backupDue(sessions(BACKUP_SESSIONS), {}, now)).toBe(true)
  })
  it('stays quiet for a month after an export or a dismissal', () => {
    const list = sessions(BACKUP_SESSIONS)
    for (const key of ['lastExportAt', 'backupDismissedAt']) {
      expect(backupDue(list, { [key]: now - BACKUP_QUIET_MS + 1 }, now)).toBe(false)
      expect(backupDue(list, { [key]: now - BACKUP_QUIET_MS }, now)).toBe(true)
    }
  })
  it('counts only sessions since the export', () => {
    expect(unsavedSessions([...sessions(3, 100), ...sessions(2, 300)], 200)).toBe(2)
    expect(backupDue(sessions(50, 100), { lastExportAt: 200 }, now)).toBe(false)
  })
})
