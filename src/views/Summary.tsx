import { useState } from 'react'
import { duration, totalMs, useCategoryName } from '../components'
import type { CompletedSession } from '../session/engine'
import { useStore } from '../store'
import { worlds } from '../worlds'

interface Props {
  session: CompletedSession
  events: string[]
  onClose: () => void
  /** Present while the session can still be taken back. Returns false if that's no longer possible. */
  onUndo?: () => unknown
}

export function Summary({ session, events, onClose, onUndo }: Props) {
  const sessions = useStore((s) => s.sessions)
  const updateSession = useStore((s) => s.updateSession)
  const categoryName = useCategoryName()
  const reached = session.plannedMs !== undefined && session.creditedMs >= session.plannedMs
  const world = worlds.find((w) => w.id === session.worldId)
  const live = sessions.find((s) => s.id === session.id) ?? session
  const [note, setNote] = useState(live.description ?? '')

  return (
    <div className="summary">
      <div className="stars" aria-hidden="true" />
      <p className="greeting">Session complete</p>
      <h2>Nicely done.</h2>
      <p className="summary-time">
        <strong>{duration(session.creditedMs)}</strong>
        {reached && <span className="muted small">Planned time reached</span>}
      </p>
      <dl>
        <dt>Activity</dt>
        <dd>{session.categoryId ? categoryName(session.categoryId) : 'None'}</dd>
        <dt>World</dt>
        <dd>{world?.name ?? 'None'}</dd>
        <dt><label htmlFor="summary-note">Note</label></dt>
        <dd>
          <input
            id="summary-note"
            className="summary-note"
            type="text"
            value={note}
            placeholder="What did you work on?"
            onChange={(e) => {
              setNote(e.target.value)
              updateSession(session.id, { description: e.target.value.trim() })
            }}
            onBlur={() => setNote((n) => n.trim())}
          />
        </dd>
      </dl>
      {events.length > 0 && (
        <ul className="summary-events">
          {events.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}
      <p className="muted">That brings you to {duration(totalMs(sessions))} in total. Every little bit counts.</p>
      <button className="primary big" autoFocus onClick={onClose}>
        {world ? `Back to ${world.name}` : 'Done'}
      </button>
      {onUndo && (
        <p className="summary-undo muted small">
          Ended by mistake? <button className="text" onClick={onUndo}>Keep going</button>
        </p>
      )}
    </div>
  )
}
