import type { Prefs } from './prefs'
import type { CompletedSession } from './session/engine'

// A quiet reminder that everything lives in this one browser. Pure; only the export and dismissal times are stored, in prefs.

const DAY_MS = 86_400_000
/** Enough new sessions to be worth losing, and enough quiet since the last export or dismissal. */
export const BACKUP_SESSIONS = 10
export const BACKUP_QUIET_MS = 30 * DAY_MS

/** Sessions finished since the last export; all of them if there never was one. */
export const unsavedSessions = (sessions: CompletedSession[], lastExportAt = 0) => sessions.filter((s) => s.endedAt > lastExportAt).length

/** Whether Home should suggest an export: many sessions not in any file, and not asked or exported in the last month. */
export function backupDue(sessions: CompletedSession[], prefs: Pick<Prefs, 'lastExportAt' | 'backupDismissedAt'>, now: number): boolean {
  if (unsavedSessions(sessions, prefs.lastExportAt) < BACKUP_SESSIONS) return false
  return now - Math.max(prefs.lastExportAt ?? 0, prefs.backupDismissedAt ?? 0) >= BACKUP_QUIET_MS
}
