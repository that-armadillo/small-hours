import { duration, totalMs, useCategoryName } from '../components'
import type { CompletedSession } from '../session/engine'
import { useStore } from '../store'
import { worlds } from '../worlds'

export function Summary({ session, events, onClose }: { session: CompletedSession; events: string[]; onClose: () => void }) {
  const sessions = useStore((s) => s.sessions)
  const categoryName = useCategoryName()
  const reached = session.plannedMs !== undefined && session.creditedMs >= session.plannedMs

  return (
    <div className="summary">
      <h2>Nicely done.</h2>
      <dl>
        <dt>Activity</dt>
        <dd>
          {categoryName(session.categoryId)}
          {session.description && <span className="muted"> · {session.description}</span>}
        </dd>
        <dt>World</dt>
        <dd>{worlds.find((w) => w.id === session.worldId)?.name ?? 'None'}</dd>
        <dt>Time</dt>
        <dd>
          {duration(session.creditedMs)}
          {reached && <span className="muted"> · planned time reached</span>}
        </dd>
      </dl>
      {events.length > 0 && (
        <ul className="summary-events">
          {events.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <p className="muted">That brings you to {duration(totalMs(sessions))} in total. Every little bit counts.</p>
      <button className="primary" autoFocus onClick={onClose}>Done</button>
    </div>
  )
}
