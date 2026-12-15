import { dateText } from './format'
import type { CompletedSession } from './session/engine'

/** Local midnight of the day containing `t`. */
export const dayStart = (t: number) => {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** The day before `start`, by the calendar rather than 24 hours, so daylight-saving days still line up. */
const prevDay = (start: number) => {
  const d = new Date(start)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime()
}

/** Credited time per calendar day for the last `n` days, oldest first, today last. Sessions count on the day they ended. */
export function lastDays(sessions: CompletedSession[], now: number, n = 7): { start: number; ms: number }[] {
  const days: { start: number; ms: number }[] = []
  for (let start = dayStart(now); days.length < n; start = prevDay(start)) days.unshift({ start, ms: 0 })
  const index = new Map(days.map((d, i) => [d.start, i]))
  for (const s of sessions) {
    const i = index.get(dayStart(s.endedAt))
    if (i !== undefined) days[i].ms += s.creditedMs
  }
  return days
}

/** Sessions grouped by the day they ended, newest day and newest session first. */
export function byDay(sessions: CompletedSession[]): { start: number; sessions: CompletedSession[] }[] {
  const groups = new Map<number, CompletedSession[]>()
  for (const s of [...sessions].sort((a, b) => b.endedAt - a.endedAt)) {
    const key = dayStart(s.endedAt)
    groups.set(key, [...(groups.get(key) ?? []), s])
  }
  return [...groups].map(([start, list]) => ({ start, sessions: list }))
}

/** "Today", "Yesterday", or a short date such as "Mon, Nov 16". */
export function dayLabel(start: number, now: number): string {
  const today = dayStart(now)
  if (start === today) return 'Today'
  if (start === prevDay(today)) return 'Yesterday'
  const sameYear = new Date(start).getFullYear() === new Date(now).getFullYear()
  return dateText(start, { weekday: 'short', month: 'short', day: 'numeric', ...(!sameYear && { year: 'numeric' }) })
}
