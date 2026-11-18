import { duration, totalMs, useCategoryName } from '../components'
import type { CompletedSession } from '../session/engine'
import { useStore } from '../store'
import { worlds } from '../worlds'

export function Summary({ session, events, onClose }: { session: CompletedSession; events: string[]; onClose: () => void }) {
  const sessions = useStore((s) => s.sessions)
  const categoryName = useCategoryName()
  const reached = session.plannedMs !== undefined && session.creditedMs >= session.plannedMs
  const world = worlds.find((w) => w.id === session.worldId)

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
        <dd>
          {session.categoryId ? categoryName(session.categoryId) : 'None'}
          {session.description && <span className="muted"> · {session.description}</span>}
        </dd>
        <dt>World</dt>
        <dd>{world?.name ?? 'None'}</dd>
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
    </div>
  )
}
