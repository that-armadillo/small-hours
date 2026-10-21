import { duration, totalMs } from '../components'
import { useStore } from '../store'
import { worlds } from '../worlds'

function greeting(hour: number) {
  if (hour < 5) return 'Still awake? These are the small hours'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function Home({ onOpenWorld }: { onOpenWorld: (id: string) => void }) {
  const sessions = useStore((s) => s.sessions)

  return (
    <>
      <section className="hero">
        <div className="stars" aria-hidden="true" />
        <p className="greeting">{greeting(new Date().getHours())}.</p>
        <h2 className="tagline">Little moments. Extraordinary worlds.</h2>
        <p className="muted">
          {sessions.length
            ? `You've gathered ${duration(totalMs(sessions))} across ${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'}. Every little bit counts.`
            : 'Pick a world and begin. Five minutes is plenty.'}
        </p>
      </section>

      <section>
        <h2 className="eyebrow">Choose a world</h2>
        <div className="worlds">
          {worlds.map((w) => (
            <button
              key={w.id}
              className={`world world-${w.id}`}
              disabled={!w.playable}
              onClick={() => onOpenWorld(w.id)}
            >
              <span className="world-art">{w.art}</span>
              <span className="world-text">
                <strong>{w.name}</strong>
                <span>{w.description}</span>
              </span>
              {!w.playable && <em className="badge">Coming later</em>}
            </button>
          ))}
        </div>
      </section>
    </>
  )
}
