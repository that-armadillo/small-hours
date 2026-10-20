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
      <button className="text back" onClick={onBack}>← All worlds</button>
      <section className={`world-banner world-${world.id}`}>
        <span className="world-art">{world.art}</span>
        <div className="world-banner-text">
          <h2>{world.name}</h2>
          <p>{world.tagline}</p>
          <div className="banner-row">
            <button className="primary big" disabled={blocked} onClick={onStart}>Start session</button>
            <ul className="banner-stats" aria-label={`Progress in ${world.name}`}>
              <li><strong>{duration(totalMs(sessions))}</strong><span>total time</span></li>
              <li><strong>{sessions.length}</strong><span>{sessions.length === 1 ? 'session' : 'sessions'}</span></li>
            </ul>
          </div>
          {blocked && <p className="muted small">{world.startBlockedHint ?? 'Not ready to start yet.'}</p>}
        </div>
      </section>

      <section>
        <h2 className="eyebrow">Map</h2>
        {world.Panel ? (
          <world.Panel onStart={onStart} />
        ) : (
          <div className="map-placeholder">
            <p className="muted">The map is still being drawn. It will appear here as your journeys begin.</p>
          </div>
        )}
      </section>

      <div className="world-cards">
        {world.Journal && (
          <section className="card">
            <h2 className="eyebrow">Journal</h2>
            <world.Journal />
          </section>
        )}

        {world.Customize && (
          <section className="card">
            <h2 className="eyebrow">Customize</h2>
            <world.Customize />
          </section>
        )}
      </div>

      <section>
        <h2 className="eyebrow">Recent</h2>
        <SessionList sessions={sessions.slice(-5).reverse()} />
      </section>
    </>
  )
}
