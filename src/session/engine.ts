// Session time accounting. Pure functions over timestamps: never frame or interval counts.

export interface Segment {
  start: number
  end?: number
}

export interface StartOptions {
  categoryId?: string
  description?: string
  plannedMs?: number
  /** Started as "Until I arrive": the planned time is the world's goal, not a chosen length. */
  untilArrival?: boolean
  worldId: string
}

export interface ActiveSession extends StartOptions {
  id: string
  segments: Segment[]
  /** Last moment the app was known to be open, used to detect unattended gaps. */
  lastSeenAt: number
}

export interface CompletedSession extends StartOptions {
  id: string
  startedAt: number
  endedAt: number
  creditedMs: number
}

// Background tabs may only tick about once a minute, so a shorter threshold would cause false alarms.
export const STALE_MS = 5 * 60_000

export const isPaused = (s: ActiveSession) => s.segments[s.segments.length - 1].end !== undefined

// Math.max guards against the system clock moving backwards.
export const creditedMs = (s: { segments: Segment[] }, now: number) =>
  s.segments.reduce((t, seg) => t + Math.max(0, (seg.end ?? now) - seg.start), 0)

export const isStale = (s: ActiveSession, now: number) => !isPaused(s) && now - s.lastSeenAt > STALE_MS

export function start(opts: StartOptions, now: number): ActiveSession {
  return { ...opts, id: crypto.randomUUID(), segments: [{ start: now }], lastSeenAt: now }
}

export function pause(s: ActiveSession, now: number): ActiveSession {
  if (isPaused(s)) return s
  const last = s.segments[s.segments.length - 1]
  return { ...s, segments: [...s.segments.slice(0, -1), { start: last.start, end: now }], lastSeenAt: now }
}

export function resume(s: ActiveSession, now: number): ActiveSession {
  if (!isPaused(s)) return s
  return { ...s, segments: [...s.segments, { start: now }], lastSeenAt: now }
}

/** Recovery after an unattended gap: cap credited time at targetMs and leave the session paused. */
export function creditUpTo(s: ActiveSession, targetMs: number, now: number): ActiveSession {
  if (isPaused(s)) return s
  const closed = s.segments.slice(0, -1)
  const last = s.segments[s.segments.length - 1]
  const runMs = Math.min(Math.max(0, targetMs - creditedMs({ segments: closed }, now)), Math.max(0, now - last.start))
  return { ...s, segments: [...closed, { start: last.start, end: last.start + runMs }], lastSeenAt: now }
}

export function finish(s: ActiveSession, now: number): CompletedSession {
  return {
    id: s.id,
    categoryId: s.categoryId,
    description: s.description,
    plannedMs: s.plannedMs,
    ...(s.untilArrival && { untilArrival: true }),
    worldId: s.worldId,
    startedAt: s.segments[0].start,
    endedAt: now,
    creditedMs: creditedMs(s, now),
  }
}

/**
 * Undo of a finish: the session as it was, with the time between `endedAt` and `now` left uncredited.
 * A running session carries on from `now`; a paused one stays paused.
 */
export function reopen(s: ActiveSession, endedAt: number, now: number): ActiveSession {
  if (isPaused(s)) return { ...s, lastSeenAt: now }
  return resume(pause(s, endedAt), now)
}
