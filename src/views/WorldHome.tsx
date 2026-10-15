import { SessionList, duration, totalMs } from '../components'
import { useStore } from '../store'
import { type WorldDefinition, startAllowed } from '../worlds'

interface Props {
  world: WorldDefinition
  onStart: () => void
  onBack: () => void
}

export function WorldHome({ world, onStart, onBack }: Props) {
  const all = useStore((s) => s.sessions)
  const sessions = all.filter((s) => s.worldId === world.id)
  const save = useStore((s) => s.worldSaves[world.id])
  const blocked = !startAllowed(world, save)

  return (
    <>
      <button className="ghost back" onClick={onBack}>← All worlds</button>
      <section className={`world-banner world-${world.id}`}>
        <span className="world-art">{world.art}</span>
        <div className="world-banner-text">
          <h2>{world.name}</h2>
          <p>{world.tagline}</p>
          <button className="primary big" disabled={blocked} onClick={onStart}>Start session</button>
          {blocked && <p className="muted small">{world.startBlockedHint ?? 'Not ready to start yet.'}</p>}
        </div>
      </section>

      <section>
        <h2>Progress</h2>
        <div className="stats">
          <div className="stat"><span className="muted small">Time in {world.name}</span><strong>{duration(totalMs(sessions))}</strong></div>
          <div className="stat"><span className="muted small">Sessions</span><strong>{sessions.length}</strong></div>
        </div>
      </section>

      <section>
        <h2>Map</h2>
        {world.Panel ? (
          <world.Panel onStart={onStart} />
        ) : (
          <div className="map-placeholder">
            <p className="muted">The map is still being drawn. It will appear here as your journeys begin.</p>
          </div>
        )}
      </section>

      {world.Journal && (
        <section>
          <h2>Journal</h2>
          <world.Journal />
        </section>
      )}

      {world.Customize && (
        <section>
          <h2>Customize</h2>
          <world.Customize />
        </section>
      )}

      <section>
        <h2>Recent</h2>
        <SessionList sessions={sessions.slice(-5).reverse()} />
      </section>
    </>
  )
}
