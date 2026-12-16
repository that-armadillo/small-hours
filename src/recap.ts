import { dayStart } from './history'
import type { CompletedSession } from './session/engine'

// Last week at a glance, derived from session history. Pure; nothing is stored except, in prefs, which week was dismissed.

/** Local midnight of the Monday that starts the week containing `t`, by the calendar so daylight-saving weeks line up. */
export function weekStart(t: number): number {
  const d = new Date(dayStart(t))
  const back = (d.getDay() + 6) % 7 // Monday = 0
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime()
}

/** The calendar week before the one containing `now`: [start, end). */
export function lastWeek(now: number): { start: number; end: number } {
  const end = weekStart(now)
  const d = new Date(end)
  return { start: new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7).getTime(), end }
}

export interface WeekRecap {
  start: number
  end: number
  totalMs: number
  sessions: number
  /** Time per activity, most first; `undefined` is "No activity". */
  byActivity: { categoryId?: string; ms: number }[]
}

/** Last week's time per activity. Sessions count in the week they ended. Undefined when last week had none. */
export function weekRecap(sessions: CompletedSession[], now: number): WeekRecap | undefined {
  const { start, end } = lastWeek(now)
  const week = sessions.filter((s) => s.endedAt >= start && s.endedAt < end)
  if (!week.length) return undefined
  const per = new Map<string | undefined, number>()
  for (const s of week) per.set(s.categoryId, (per.get(s.categoryId) ?? 0) + s.creditedMs)
  return {
    start,
    end,
    totalMs: week.reduce((t, s) => t + s.creditedMs, 0),
    sessions: week.length,
    byActivity: [...per].map(([categoryId, ms]) => ({ categoryId, ms })).sort((a, b) => b.ms - a.ms),
  }
}

/** Shown from the start of a new week until dismissed for that week. */
export const showRecap = (recap: WeekRecap | undefined, dismissedWeek: number | undefined) => !!recap && dismissedWeek !== recap.end
