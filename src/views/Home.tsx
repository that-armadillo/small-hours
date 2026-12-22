import { duration, totalMs, useCategoryName } from '../components'
import { backupDue, unsavedSessions } from '../backup'
import { downloadSave } from '../downloadSave'
import { describeStart, sameAsLast } from '../quickStart'
import { showRecap, weekRecap } from '../recap'
import { useStore } from '../store'
import { useEffect } from 'react'
import { type WorldDefinition, startAllowed, warmScene, worlds } from '../worlds'

function greeting(hour: number) {
  if (hour < 5) return 'Still awake? These are the small hours'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

interface Props {
  onOpenWorld: (id: string) => void
  onStartWorld: (id: string) => void
}

export function Home({ onOpenWorld, onStartWorld }: Props) {
  const sessions = useStore((s) => s.sessions)
  const saves = useStore((s) => s.worldSaves)
  // The world played most recently, if it has a save to come back to.
  const lastWorldId = sessions.filter((s) => s.worldId).at(-1)?.worldId
  const resume = worlds.find((w) => w.playable && saves[w.id] !== undefined && (w.id === lastWorldId || w.destinationName?.(saves[w.id])))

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

      <Recap />

      {resume && <Continue world={resume} save={saves[resume.id]} onOpen={() => onOpenWorld(resume.id)} onStart={() => onStartWorld(resume.id)} />}

      <Backup />

      <section>
        <h2 className="eyebrow">{resume ? 'All worlds' : 'Choose a world'}</h2>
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
    const lines = list.length && w.weekRecap ? w.weekRecap(saves[w.id], recap, list) : []
    return lines.map((line) => ({ key: `${w.id}-${line}`, world: w.name, line }))
  })
  return (
    <section className="card recap" aria-labelledby="recap-title">
      <div className="section-head">
        <p className="eyebrow" id="recap-title">Last week</p>
        <button className="text" onClick={() => setPrefs({ recapDismissed: recap.end })}>Dismiss</button>
      </div>
      <strong className="recap-total">
        {duration(recap.totalMs)} across {recap.sessions} {recap.sessions === 1 ? 'session' : 'sessions'}
      </strong>
      <ul className="recap-list">
        {recap.byActivity.map((a) => (
          <li key={a.categoryId ?? 'none'}>
            <span>{categoryName(a.categoryId)}</span>
            <span className="recap-bar" aria-hidden="true"><span style={{ width: `${(100 * a.ms) / Math.max(1, recap.byActivity[0].ms)}%` }} /></span>
            <span className="muted">{duration(a.ms)}</span>
          </li>
        ))}
      </ul>
      {worldLines.length > 0 && (
        <ul className="recap-world muted small">
          {worldLines.map((l) => <li key={l.key}>{l.world}: {l.line}</li>)}
        </ul>
      )}
    </section>
  )
}

/** Now and then, a reminder that progress lives in this browser only. One export or dismissal quiets it for a month. */
function Backup() {
  const sessions = useStore((s) => s.sessions)
  const prefs = useStore((s) => s.prefs)
  const setPrefs = useStore((s) => s.setPrefs)
  if (!backupDue(sessions, prefs, Date.now())) return null
  return (
    <section className="card backup" aria-labelledby="backup-title">
      <div>
        <p className="eyebrow" id="backup-title">Keep a copy</p>
        <span className="muted">{unsavedSessions(sessions, prefs.lastExportAt)} sessions are saved only in this browser. An export keeps them safe.</span>
      </div>
      <div className="continue-actions">
        <button className="text" onClick={() => setPrefs({ backupDismissedAt: Date.now() })}>Not now</button>
        <button onClick={downloadSave}>Export save</button>
      </div>
    </section>
  )
}

/** A returning visitor's way straight back in: where the journey stands and one button to carry on. */
function Continue({ world, save, onOpen, onStart }: { world: WorldDefinition; save: unknown; onOpen: () => void; onStart: () => void }) {
  const ready = startAllowed(world, save)
  const destination = world.destinationName?.(save)
  const left = world.suggestedMs?.(save)
  const sessions = useStore((s) => s.sessions)
  const categories = useStore((s) => s.categories)
  const startSession = useStore((s) => s.startSession)
  const categoryName = useCategoryName()
  // Skips the Start screen: last time's activity and length, toward the destination that is set now.
  const quick = sameAsLast(world.id, { allowed: ready, goalMs: left }, sessions, categories)
  // A start is one click away here, so fetch the scene now.
  useEffect(() => {
    if (ready) warmScene(world)
  }, [ready, world])
  return (
    <section className="continue card" aria-labelledby="continue-title">
      <button className="continue-art" onClick={onOpen} aria-hidden="true" tabIndex={-1}>
        <span className="world-art">{world.art}</span>
      </button>
      <div className="continue-text">
        <p className="eyebrow" id="continue-title">Continue · {world.name}</p>
        {ready && destination ? (
          <>
            <strong>Heading to {destination}</strong>
            {left !== undefined && <span className="muted">About {duration(left)} to go</span>}
            {quick && <span className="muted small" id="quick-start-desc">Last time: {describeStart(quick, categoryName)}</span>}
          </>
        ) : (
          <>
            <strong>Your traveler is waiting</strong>
            <span className="muted">Choose where to go next on the map.</span>
          </>
        )}
      </div>
      <div className="continue-actions">
        {ready ? (
          <>
            <button className="text" onClick={onOpen}>Map</button>
            {quick ? (
              <>
                <button onClick={onStart}>Start session</button>
                <button className="primary" aria-describedby="quick-start-desc" onClick={() => startSession(quick)}>Same as last time</button>
              </>
            ) : (
              <button className="primary" onClick={onStart}>Start session</button>
            )}
          </>
        ) : (
          <button className="primary" onClick={onOpen}>Open map</button>
        )}
      </div>
    </section>
  )
}
