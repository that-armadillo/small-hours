import { SessionList, duration, totalMs, useCategoryName } from '../components'
import { useStore } from '../store'

const DAY = 86_400_000

export function History() {
  const sessions = useStore((s) => s.sessions)
  const categoryName = useCategoryName()
  const now = Date.now()
  const since = (days: number) => totalMs(sessions.filter((s) => s.endedAt > now - days * DAY))

  const byCategory = new Map<string | undefined, number>()
  for (const s of sessions) byCategory.set(s.categoryId, (byCategory.get(s.categoryId) ?? 0) + s.creditedMs)
  const rows = [...byCategory].sort((a, b) => b[1] - a[1])
  const max = rows[0]?.[1] ?? 1

  if (!sessions.length) {
    return (
      <section>
        <h2 className="eyebrow">Your time</h2>
        <p className="muted">No sessions yet. Finish one and your time will add up here.</p>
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
        <h2 className="eyebrow">Sessions</h2>
        <SessionList sessions={[...sessions].reverse()} />
      </section>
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
