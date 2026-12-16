import type { CompletedSession } from './session/engine'
import type { FinishUndo } from './store'

// The Summary shown after "End session" lives in React state, so a reload used to lose it, and its undo with it.
// It is kept in sessionStorage (this tab only) until it is closed. Presentation only: nothing here is progress.

export interface StashedSummary {
  session: CompletedSession
  events: string[]
  undo?: FinishUndo
}

const KEY = 'small-hours:summary'
/** A summary from longer ago than this is no longer "just finished"; a restored tab starts fresh. */
export const SUMMARY_TTL_MS = 60 * 60_000

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Reads a stashed summary still worth showing: recent, and for a session that is still in `sessions`. */
export function loadSummary(sessions: CompletedSession[], now: number): StashedSummary | undefined {
  let raw: unknown
  try {
    raw = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
  } catch {
    return undefined
  }
  if (!isObject(raw) || !isObject(raw.session) || !Array.isArray(raw.events) || !raw.events.every((e) => typeof e === 'string')) return undefined
  const session = raw.session as unknown as CompletedSession
  if (typeof session.id !== 'string' || typeof session.endedAt !== 'number' || now - session.endedAt > SUMMARY_TTL_MS) return undefined
  if (!sessions.some((s) => s.id === session.id)) return undefined
  const undo = isObject(raw.undo) && isObject(raw.undo.active) && isObject(raw.undo.done) ? (raw.undo as unknown as FinishUndo) : undefined
  return { session, events: raw.events as string[], ...(undo && { undo }) }
}

/** Stashes the summary on screen, or clears it when there is none. Best-effort. */
export function saveSummary(summary: StashedSummary | undefined) {
  try {
    if (summary) sessionStorage.setItem(KEY, JSON.stringify(summary))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Storage full or blocked: the summary just won't survive a reload.
  }
}
