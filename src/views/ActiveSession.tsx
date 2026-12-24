import { useEffect, useRef, useState } from 'react'
import { clock, duration, useCategoryName, useNow } from '../components'
import { type ActiveSession, type CompletedSession, creditedMs, isPaused, isStale } from '../session/engine'
import { SOUND_ON } from '../prefs'
import { type FinishUndo, useStore } from '../store'
import { useMediaKeys } from '../mediaKeys'
import { askToPersist } from '../storageHealth'
import { useWakeLock } from '../wakeLock'
import { type WorldDefinition, creditWorld, worlds } from '../worlds'

interface Props {
  active: ActiveSession
  onFinished: (s: CompletedSession, events: string[], undo?: FinishUndo) => void
}

const ANNOUNCE_MS = 5 * 60_000

// Read at call time, and a stale session is left alone: its gap belongs to the recovery dialog.
const pauseIfLive = () => {
  const { active, pause } = useStore.getState()
  if (active && !isStale(active, Date.now())) pause()
}
const resumeIfPaused = () => useStore.getState().resume()

export function ActiveSessionView({ active, onFinished }: Props) {
  const { pause, resume, touch, finish, setActiveDescription } = useStore.getState()
  const categoryName = useCategoryName()
  const now = useNow()
  const [immersive, setImmersive] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  const [note, setNote] = useState(active.description ?? '')
  const [noteOpen, setNoteOpen] = useState(false)
  useEffect(() => setNote(active.description ?? ''), [active.id])
  const idle = useIdle(3500)
  const master = useStore((s) => s.prefs.volume.master)
  const sound = master > 0
  const lastMaster = useRef(master || SOUND_ON)
  if (master > 0) lastMaster.current = master
  const setVolume = useStore((s) => s.setVolume)

  const World = worlds.find((w) => w.id === active.worldId)
  const Scene = World?.Scene
  const paused = isPaused(active)
  const stale = isStale(active, now)
  const elapsed = creditedMs(active, stale ? active.lastSeenAt : now)
  const scenePaused = paused || stale
  const planned = active.plannedMs
  const milestone = Math.floor(elapsed / ANNOUNCE_MS)
  const reached = planned !== undefined && elapsed >= planned
  // Keep the screen on while the timer runs; let it sleep on pause.
  useWakeLock(!scenePaused)
  useMediaKeys({
    on: !!Scene && sound,
    paused: scenePaused,
    label: active.description || (active.categoryId ? categoryName(active.categoryId) : 'Session'),
    onPlay: resumeIfPaused,
    onPause: pauseIfLive,
  })
  const canNote = !immersive && !stale
  // The field takes the label's place, so nothing moves when it opens.
  const editing = canNote && noteOpen
  const noteField = (
    <input
      className="session-note"
      type="text"
      aria-label="Session note"
      placeholder="Jot down what you're working on…"
      value={note}
      autoFocus
      enterKeyHint="done"
      onChange={(e) => {
        setNote(e.target.value)
        setActiveDescription(e.target.value.trim())
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') setNoteOpen(false)
      }}
      onBlur={() => {
        setNote((n) => n.trim())
        setNoteOpen(false)
      }}
    />
  )
  const end = () => {
    // Read at call time: the recovery dialog may have just capped the session.
    const { active: before, worldSaves } = useStore.getState()
    if (!before) return
    const saveBefore = worldSaves[before.worldId]
    const done = finish()
    if (!done) return
    const events = creditWorld(done)
    void askToPersist(useStore.getState().sessions.length)
    onFinished(done, events, { active: before, done, saveBefore, saveAfter: useStore.getState().worldSaves[done.worldId] })
  }

  // Heartbeat lets a reopened app tell a quick refresh apart from hours of unattended time.
  useEffect(() => {
    const beat = () => {
      const a = useStore.getState().active
      if (a && !isStale(a, Date.now())) touch()
    }
    const id = setInterval(beat, 15_000)
    // Browsers throttle timers in hidden tabs, so record the last moment the tab was seen when it hides.
    const onVisibility = () => document.visibilityState === 'hidden' && beat()
    window.addEventListener('pagehide', beat)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(id)
      window.removeEventListener('pagehide', beat)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [touch])

  // Space pauses and resumes, unless a control or dialog has the keyboard (they use Space themselves).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target instanceof Element ? e.target : document.body
      if (t.closest('button, input, textarea, select, a, dialog, [tabindex]') || document.querySelector('dialog[open]')) return
      e.preventDefault()
      const a = useStore.getState().active
      if (a) (isPaused(a) ? resume : pause)()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pause, resume])

  useEffect(() => {
    document.title = `${paused ? 'Paused · ' : ''}${clock(elapsed)} · Small Hours`
  }, [paused, elapsed])
  useEffect(() => () => {
    document.title = 'Small Hours'
  }, [])

  return (
    <div className={`session ${paused ? 'is-paused' : ''}`}>
      {Scene ? (
        <Scene session={active} elapsedMs={elapsed} paused={scenePaused} immersive={immersive} hud={null} />
      ) : (
        <div className="scene" aria-hidden="true" />
      )}
      <div className="session-ui">
        <p className={`timer${reached ? ' is-done' : ''}${elapsed >= 3_600_000 ? ' is-long' : ''}`} role="timer" aria-label={`Elapsed ${duration(elapsed)}`}>{clock(elapsed)}</p>
        {/* The timer itself stays silent; screen readers hear progress every five minutes instead of every second. */}
        <p className="sr-only" aria-live="polite">{milestone ? `${duration(milestone * ANNOUNCE_MS)} elapsed` : ''}</p>
        <div className="session-label">
          {editing ? (
            noteField
          ) : !immersive && (
            <>
              {active.categoryId && <span>{categoryName(active.categoryId)}{active.description && <span className="comma">,</span>}</span>}
              {canNote ? (
                <button
                  className={`text session-note-open${active.description ? '' : ' is-empty'}${idle && !paused ? ' is-idle' : ''}`}
                  title={active.description ? 'Edit note' : undefined}
                  aria-label={active.description ? `Edit note: ${active.description}` : undefined}
                  onClick={() => setNoteOpen(true)}
                >
                  {active.description || 'Add a note'}
                </button>
              ) : (
                active.description
              )}
            </>
          )}
        </div>
        <p className="session-message" aria-live="polite">
          {paused ? 'Resting. Take all the time you need.' : reached ? `Your ${duration(planned)} is up. Keep going as long as you like.` : ''}
        </p>
        {!immersive && !paused && planned !== undefined && !reached && !active.untilArrival && (
          <p className="session-plan">{duration(Math.ceil((planned - elapsed) / 60_000) * 60_000)} left of {duration(planned)}</p>
        )}
      </div>
      <div className={`session-bar${idle && !paused ? ' is-idle' : ''}`}>
        {immersive ? (
          <button className="text" onClick={() => setImmersive(false)}>Show details</button>
        ) : (
          <>
            {paused ? (
              <button className="text is-lit" aria-keyshortcuts="Space" title="Resume (Space)" onClick={resume}>Resume</button>
            ) : (
              <button className="text" aria-keyshortcuts="Space" title="Pause (Space)" onClick={pause}>Pause</button>
            )}
            {World?.Panel && <button className="text" onClick={() => setMapOpen(true)}>Map</button>}
            {Scene && (
              <button className="text" aria-label="Sound" aria-pressed={sound} title={sound ? 'Sound is on' : 'Sound is off'} onClick={() => setVolume({ master: sound ? 0 : lastMaster.current })}>
                <SoundIcon on={sound} />
              </button>
            )}
            <button className="text" aria-label="Hide details" title="Hide details" onClick={() => (setNoteOpen(false), setImmersive(true))}>
              <EyeOff />
            </button>
            <button className="text" onClick={end}>End session</button>
          </>
        )}
      </div>
      {mapOpen && World?.Panel && <MapOverlay Panel={World.Panel} elapsedMs={elapsed} onClose={() => setMapOpen(false)} />}
      {stale && <Recovery active={active} now={now} onFinish={end} />}
    </div>
  )
}

function EyeOff() {
  return (
    <svg width="26" height="26" viewBox="0 0 13 13" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
      <path d="M4 3h5v1h-5zM2 4h2v1h-2zM9 4h2v1h-2zM1 5h1v1h-1zM11 5h1v1h-1zM0 6h1v1h-1zM12 6h1v1h-1zM1 7h1v1h-1zM11 7h1v1h-1zM2 8h2v1h-2zM9 8h2v1h-2zM4 9h5v1h-5zM5 5h3v3h-3z" />
      <path d="M1 11h1v-1h1v-1h1v-1h1v-1h1v-1h1v-1h1v-1h1v-1h1v-1h1v-1h1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1z" />
    </svg>
  )
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg width="26" height="26" viewBox="0 0 13 13" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
      <path d="M0 4h3v-1h1v-1h1v-1h1v11h-1v-1h-1v-1h-1v-1h-3z" />
      {on ? <path d="M8 4h1v5h-1zM10 2h1v1h-1zM11 3h1v7h-1zM10 10h1v1h-1z" /> : <path d="M8 4h1v1h1v1h1v-1h1v-1h1v1h-1v1h-1v1h1v1h1v1h-1v-1h-1v-1h-1v1h-1v1h-1v-1h1v-1h1v-1h-1v-1h-1z" />}
    </svg>
  )
}

function Recovery({ active, now, onFinish }: { active: ActiveSession; now: number; onFinish: () => void }) {
  const { creditUpTo, resume } = useStore.getState()
  const ref = useRef<HTMLDialogElement>(null)
  const allMs = creditedMs(active, now)
  const seenMs = creditedMs(active, active.lastSeenAt)
  const maxMin = Math.floor(allMs / 60_000)
  // Nothing is chosen at first: only the person knows whether they carried on while the app was away.
  const [count, setCount] = useState<'all' | 'seen' | 'other'>()
  const [text, setText] = useState(() => String(Math.min(maxMin, Math.round((active.plannedMs ?? seenMs) / 60_000))))
  const minutes = Math.min(maxMin, Math.max(0, Math.round(Number(text)) || 0))
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  const apply = (then: () => void) => {
    creditUpTo(count === 'all' ? allMs : count === 'seen' ? seenMs : minutes * 60_000)
    then()
  }

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="recovery-title" onCancel={(e) => e.preventDefault()}>
      <h2 id="recovery-title">Welcome back</h2>
      <p>
        Your session was still running when Small Hours was last open, {duration(now - active.lastSeenAt)} ago.
        How much time should count?
      </p>
      <fieldset>
        <legend className="sr-only">Time to count</legend>
        <div className="chips lengths">
          {([['all', `All ${duration(allMs)}`], ['seen', `Only the first ${duration(seenMs)}`], ['other', 'Other']] as const).map(([id, label]) => (
            <label key={id} className="chip">
              <input type="radio" name="count" checked={count === id} onChange={() => setCount(id)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {count === 'other' && (
        <label className="field inline">
          <input
            type="number"
            min={0}
            max={maxMin}
            value={text}
            aria-label="Minutes to count"
            onChange={(e) => setText(e.target.value)}
            onBlur={() => setText(String(minutes))}
          />
          <span>minutes (up to {maxMin})</span>
        </label>
      )}
      <div className="actions">
        <button disabled={!count} onClick={() => apply(onFinish)}>Finish session</button>
        <button className="ember" disabled={!count} onClick={() => apply(resume)}>Keep going</button>
      </div>
    </dialog>
  )
}

/** True once there has been no pointer, touch or key activity for `ms`. */
function useIdle(ms: number) {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    let timer: number
    const wake = () => {
      setIdle(false)
      clearTimeout(timer)
      timer = window.setTimeout(() => setIdle(true), ms)
    }
    wake()
    const events = ['pointermove', 'pointerdown', 'keydown', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, wake, { passive: true }))
    return () => {
      clearTimeout(timer)
      events.forEach((e) => window.removeEventListener(e, wake))
    }
  }, [ms])
  return idle
}

/** The world's map over the session, live. Esc or a click outside closes it. */
function MapOverlay({ Panel, elapsedMs, onClose }: { Panel: NonNullable<WorldDefinition['Panel']>; elapsedMs: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} className="dialog map-overlay" aria-label="Map" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <Panel liveMs={elapsedMs} />
      <div className="actions">
        <button autoFocus onClick={onClose}>Close map</button>
      </div>
    </dialog>
  )
}
