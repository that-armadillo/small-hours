import type { ActivityCategory } from './store'
import type { CompletedSession, StartOptions } from './session/engine'

/** Whole minutes offered for "Until I arrive": never zero, rounded up so the goal is always reached. */
export const goalMinutes = (goalMs: number) => Math.max(1, Math.ceil(goalMs / 60_000))

/**
 * "Same as last time": the last session's activity and length, toward the world's current destination.
 * Undefined when there is no last session in this world or it can't start now (no destination left).
 */
export function sameAsLast(
  worldId: string,
  /** Whether the world allows a start now, and the time to its current goal (from the registry). */
  world: { allowed: boolean; goalMs?: number },
  sessions: CompletedSession[],
  categories: ActivityCategory[],
): StartOptions | undefined {
  const last = [...sessions].reverse().find((s) => s.worldId === worldId)
  if (!last || !world.allowed) return undefined
  // An archived or removed activity falls back to None.
  const categoryId = categories.some((c) => c.id === last.categoryId && !c.archived) ? last.categoryId : undefined
  if (last.untilArrival) {
    // The trip left is what counts now, not last time's length. No goal: carry on open-ended.
    if (world.goalMs !== undefined) return { worldId, categoryId, plannedMs: goalMinutes(world.goalMs) * 60_000, untilArrival: true }
    return { worldId, categoryId }
  }
  return { worldId, categoryId, plannedMs: last.plannedMs }
}

/** A short description of those options: "Reading · until I arrive". */
export function describeStart(opts: StartOptions, categoryName: (id?: string) => string): string {
  const length = opts.untilArrival ? 'until I arrive' : opts.plannedMs ? `${Math.round(opts.plannedMs / 60_000)} min` : 'open-ended'
  return `${opts.categoryId ? categoryName(opts.categoryId) : 'No activity'} · ${length}`
}
