import { Candle } from '../candles'
import { SessionList, dateText, duration, totalMs, useCategoryName } from '../components'
import { byDay, dayLabel, filterSessions, lastDays } from '../history'
import { useState } from 'react'
import type { CompletedSession } from '../session/engine'
import { showRecap, weekRecap } from '../recap'
import { useStore } from '../store'
import { worlds } from '../worlds'
import { EditSession } from './EditSession'
import { LogSession } from './LogSession'

/** Days listed at first, and added by each "Show more". */
const DAYS_STEP = 14
const ANY = '*'

export function History() {
  const sessions = useStore((s) => s.sessions)
  const categoryName = useCategoryName()
  const [editing, setEditing] = useState<CompletedSession>()
  const [logging, setLogging] = useState(false)
  const [activity, setActivity] = useState(ANY)
  const [text, setText] = useState('')
  const [shown, setShown] = useState(DAYS_STEP)
  const now = Date.now()
  // Calendar days, the same as the candles below, so the two always agree.
  const since = (days: number) => lastDays(sessions, now, days).reduce((t, d) => t + d.ms, 0)

  const byCategory = new Map<string | undefined, number>()
  for (const s of sessions) byCategory.set(s.categoryId, (byCategory.get(s.categoryId) ?? 0) + s.creditedMs)
  const rows = [...byCategory].sort((a, b) => b[1] - a[1])
  const max = Math.max(1, rows[0]?.[1] ?? 0)

  // Falls back to every activity if the chosen one has no sessions left. '' stands for "No activity".
  const chosen = rows.some(([id]) => (id ?? '') === activity) ? activity : ANY
  const filtering = chosen !== ANY || text.trim() !== ''
  const found = filterSessions(sessions, { categoryId: chosen === ANY ? null : chosen || undefined, text }, categoryName)
  const days = byDay(found)
  const logButton = <button onClick={() => setLogging(true)}>Log a session</button>
  const logDialog = logging && <LogSession onClose={() => setLogging(false)} />

  if (!sessions.length) {
    return (
      <>
        <h1>History</h1>
        <p className="prose">No sessions yet. Finish one and it lights a candle here.</p>
        {logButton}
        {logDialog}
      </>
    )
  }

  const week = lastDays(sessions, now)
  const weekSessions = sessions.filter((s) => s.endedAt >= week[0].start).length
  return (
    <>
      <div className="section-head">
        <h1>History</h1>
        {logButton}
      </div>
      <div className="history">
        <section>
          <h2 className="lead">{duration(since(7))} this week</h2>
          <p className="sub">{weekSessions} {weekSessions === 1 ? 'session' : 'sessions'} in the last 7 days</p>
          <Week days={week} now={now} />
          <Recap />
          <h2>All time</h2>
          <p className="prose">{duration(totalMs(sessions))} in {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}, {duration(since(30))} of it in the last 30 days.</p>
          <ul className="bars">
            {rows.map(([id, ms]) => (
              <li key={id ?? 'none'}>
                <span>{categoryName(id)}</span>
                <span className="track" aria-hidden="true"><span style={{ width: `${(ms / max) * 100}%` }} /></span>
                <span>{duration(ms)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="sr-only">Sessions</h2>
          <div className="history-filter">
            <input type="search" aria-label="Search notes" placeholder="Search notes" value={text} onChange={(e) => (setText(e.target.value), setShown(DAYS_STEP))} />
            <select aria-label="Activity" value={chosen} onChange={(e) => (setActivity(e.target.value), setShown(DAYS_STEP))}>
              <option value={ANY}>All activities</option>
              {rows.map(([id]) => <option key={id ?? ''} value={id ?? ''}>{categoryName(id)}</option>)}
            </select>
          </div>
          <p className="meta" role="status">
            {filtering && (found.length ? `${found.length} ${found.length === 1 ? 'session' : 'sessions'}, ${duration(totalMs(found))}` : 'No sessions match.')}
          </p>
          {days.slice(0, shown).map((d) => (
            <div key={d.start} className="day">
              <h3>{dayLabel(d.start, now)}</h3>
              <SessionList sessions={d.sessions} onEdit={setEditing} />
            </div>
          ))}
          {days.length > shown && <button onClick={() => setShown(shown + DAYS_STEP)}>Show more</button>}
        </section>
      </div>
      {logDialog}
      {editing && <EditSession key={editing.id} session={editing} onClose={() => setEditing(undefined)} />}
    </>
  )
}

/** Tallest candle of the week, in art pixels. */
const TALLEST = 46

/** A candle per day, today's burning. A gentle picture of rhythm, never a streak. */
function Week({ days, now }: { days: { start: number; ms: number }[]; now: number }) {
  const max = Math.max(...days.map((d) => d.ms), 1)
  return (
    <ol className="week" aria-label="Time per day over the last 7 days">
      {days.map((d, i) => {
        const today = i === days.length - 1
        return (
          <li key={d.start} className={today ? 'is-today' : undefined}>
            <span className="sr-only">{`${dayLabel(d.start, now)}: ${d.ms ? duration(d.ms) : 'no time'}`}</span>
            <Candle tall={d.ms ? Math.max(4, Math.round((d.ms / max) * TALLEST)) : 0} lit={today} />
            <span aria-hidden="true">{today ? 'Today' : dateText(d.start, { weekday: 'short' })}</span>
            <span className="week-time" aria-hidden="true">
              <span className="roomy">{d.ms ? duration(d.ms) : ''}</span>
              <span className="tight">{d.ms ? `${Math.round(d.ms / 60_000)}m` : ''}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Last week at a glance, from the start of a new week until dismissed. No streaks, no comparisons. */
function Recap() {
  const sessions = useStore((s) => s.sessions)
  const saves = useStore((s) => s.worldSaves)
  const dismissed = useStore((s) => s.prefs.recapDismissed)
  const setPrefs = useStore((s) => s.setPrefs)
  const categoryName = useCategoryName()
  const recap = weekRecap(sessions, Date.now())
  if (!recap || !showRecap(recap, dismissed)) return null
  const inWeek = (w: string) => sessions.filter((s) => s.worldId === w && s.endedAt >= recap.start && s.endedAt < recap.end)
  const worldLines = worlds.flatMap((w) => {
    const list = inWeek(w.id)
    return list.length && w.weekRecap ? w.weekRecap(saves[w.id], recap, list) : []
  })
  return (
    <section className="recap" aria-labelledby="recap-title">
      <h2 id="recap-title">Last week</h2>
      <p className="prose">
        {duration(recap.totalMs)} in {recap.sessions} {recap.sessions === 1 ? 'session' : 'sessions'}:{' '}
        {recap.byActivity.map((a) => `${categoryName(a.categoryId)} ${duration(a.ms)}`).join(', ')}.
      </p>
      {worldLines.map((line) => <p key={line} className="prose">{line}.</p>)}
      <button className="text" onClick={() => setPrefs({ recapDismissed: recap.end })}>Put it away</button>
    </section>
  )
}
