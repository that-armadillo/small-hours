import { SessionList, dateText, duration, totalMs, useCategoryName } from '../components'
import { byDay, dayLabel, filterSessions, lastDays } from '../history'
import { useState } from 'react'
import type { CompletedSession } from '../session/engine'
import { useStore } from '../store'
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
  // Calendar days, the same as the chart below, so the two always agree.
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
      <section>
        <h2 className="eyebrow">Your time</h2>
        <p className="muted">No sessions yet. Finish one and your time will add up here.</p>
        {logButton}
        {logDialog}
      </section>
    )
  }

  return (
    <>
      <section>
        <h2 className="eyebrow">Your time</h2>
        <div className="stats">
          <Stat label="Last 7 days" value={duration(since(7))} />
          <Stat label="Last 30 days" value={duration(since(30))} />
          <Stat label="All time" value={duration(totalMs(sessions))} />
          <Stat label="Sessions" value={String(sessions.length)} />
        </div>
      </section>

      <section>
        <h2 className="eyebrow">Last 7 days</h2>
        <Week days={lastDays(sessions, now)} now={now} />
      </section>

      {rows.length > 0 && (
        <section>
          <h2 className="eyebrow">By activity</h2>
          <ul className="bars">
            {rows.map(([id, ms]) => (
              <li key={id ?? 'none'}>
                <span>{categoryName(id)}</span>
                <span className="bar"><span style={{ width: `${(ms / max) * 100}%` }} /></span>
                <span className="muted">{duration(ms)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="section-head history-head">
          <h2 className="eyebrow">Sessions</h2>
          {logButton}
        </div>
        <div className="history-filter">
          <select aria-label="Activity" value={chosen} onChange={(e) => (setActivity(e.target.value), setShown(DAYS_STEP))}>
            <option value={ANY}>All activities</option>
            {rows.map(([id]) => <option key={id ?? ''} value={id ?? ''}>{categoryName(id)}</option>)}
          </select>
          <input type="search" aria-label="Search notes" placeholder="Search notes…" value={text} onChange={(e) => (setText(e.target.value), setShown(DAYS_STEP))} />
        </div>
        <p className="muted small history-found" role="status">
          {filtering && (found.length ? `${found.length} ${found.length === 1 ? 'session' : 'sessions'} · ${duration(totalMs(found))}` : 'No sessions match.')}
        </p>
        <div className="days">
          {days.slice(0, shown).map((d) => (
            <div key={d.start} className="day">
              <h3 className="day-head">
                <span>{dayLabel(d.start, now)}</span>
                <span className="muted">{duration(totalMs(d.sessions))}</span>
              </h3>
              <SessionList sessions={d.sessions} when="time" onEdit={setEditing} />
            </div>
          ))}
        </div>
        {days.length > shown && (
          <div className="actions">
            <button onClick={() => setShown(shown + DAYS_STEP)}>Show more</button>
          </div>
        )}
      </section>
      {logDialog}
      {editing && <EditSession key={editing.id} session={editing} onClose={() => setEditing(undefined)} />}
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="muted small">{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

/** Minutes per day as soft columns, today highlighted. A gentle picture of rhythm, never a streak. */
function Week({ days, now }: { days: { start: number; ms: number }[]; now: number }) {
  const max = Math.max(...days.map((d) => d.ms), 1)
  return (
    <ol className="week card" aria-label="Time per day over the last 7 days">
      {days.map((d, i) => {
        const today = i === days.length - 1
        const name = today ? 'Today' : dateText(d.start, { weekday: 'short' })
        return (
          <li key={d.start} className={today ? 'is-today' : undefined}>
            <span className="sr-only">{`${dayLabel(d.start, now)}: ${d.ms ? duration(d.ms) : 'no time'}`}</span>
            <span className="week-value" aria-hidden="true">{d.ms ? duration(d.ms) : ''}</span>
            <span className="week-track" aria-hidden="true">
              <span className="week-fill" style={{ height: d.ms ? `${Math.max(4, (d.ms / max) * 100)}%` : 0 }} />
            </span>
            <span className="week-day" aria-hidden="true">{name}</span>
          </li>
        )
      })}
    </ol>
  )
}
