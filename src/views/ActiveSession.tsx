import { useEffect, useRef, useState } from 'react'
import { clock, duration, useCategoryName, useNow } from '../components'
import { type ActiveSession, type CompletedSession, creditedMs, isPaused, isStale } from '../session/engine'
import { useStore } from '../store'
import { creditWorld, worlds } from '../worlds'

interface Props {
  active: ActiveSession
  onFinished: (s: CompletedSession, events: string[]) => void
}

export function ActiveSessionView({ active, onFinished }: Props) {
  const { pause, resume, touch, finish } = useStore.getState()
  const categoryName = useCategoryName()
  const now = useNow()
  const [immersive, setImmersive] = useState(false)

  const Scene = worlds.find((w) => w.id === active.worldId)?.Scene
  const paused = isPaused(active)
  const elapsed = creditedMs(active, now)
  const planned = active.plannedMs
  const reached = planned !== undefined && elapsed >= planned
  const end = () => {
    const done = finish()
    if (done) onFinished(done, creditWorld(done))
  }

  // Heartbeat lets a reopened app tell a quick refresh apart from hours of unattended time.
  useEffect(() => {
    const beat = () => {
      const a = useStore.getState().active
      if (a && !isStale(a, Date.now())) touch()
    }
    const id = setInterval(beat, 15_000)
    window.addEventListener('pagehide', beat)
    return () => {
      clearInterval(id)
      window.removeEventListener('pagehide', beat)
    }
  }, [touch])

  useEffect(() => {
    document.title = `${paused ? 'Paused · ' : ''}${clock(elapsed)} · Small Hours`
  }, [paused, elapsed])
  useEffect(() => () => {
    document.title = 'Small Hours'
  }, [])

  return (
    <div className={`session ${paused ? 'is-paused' : ''}`}>
      {Scene ? (
        <Scene session={active} elapsedMs={elapsed} paused={paused} immersive={immersive} />
      ) : (
        <div className="scene" aria-hidden="true" />
      )}
      <div className="session-ui">
        {!immersive && (
          <p className="session-label">
            {categoryName(active.categoryId)}
            {active.description && <span className="muted"> · {active.description}</span>}
          </p>
        )}
        <p className="timer" role="timer" aria-label={`Elapsed ${duration(elapsed)}`}>{clock(elapsed)}</p>
        <p className="muted" aria-live="polite">
          {paused ? 'Resting. Take all the time you need.' : reached ? `Your planned ${duration(planned)} is complete. Keep going as long as you like.` : ''}
        </p>
        {planned !== undefined && !immersive && (
          <progress value={Math.min(elapsed, planned)} max={planned} aria-label="Planned time" />
        )}
        <div className="actions">
          {immersive ? (
            <button className="ghost" onClick={() => setImmersive(false)}>Show controls</button>
          ) : (
            <>
              {paused ? <button className="primary" onClick={resume}>Resume</button> : <button onClick={pause}>Pause</button>}
              <button onClick={end}>End session</button>
              <button className="ghost" onClick={() => setImmersive(true)}>Hide controls</button>
            </>
          )}
        </div>
      </div>
      {isStale(active, now) && <Recovery active={active} now={now} onFinish={end} />}
    </div>
  )
}

function Recovery({ active, now, onFinish }: { active: ActiveSession; now: number; onFinish: () => void }) {
  const { creditUpTo, resume } = useStore.getState()
  const ref = useRef<HTMLDialogElement>(null)
  const maxMin = Math.floor(creditedMs(active, now) / 60_000)
  const [minutes, setMinutes] = useState(() => Math.round(creditedMs(active, active.lastSeenAt) / 60_000))
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  const apply = (then: () => void) => {
    creditUpTo(minutes * 60_000)
    then()
  }

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="recovery-title" onCancel={(e) => e.preventDefault()}>
      <h2 id="recovery-title">Welcome back</h2>
      <p>
        Your session was still running when Small Hours was last open, {duration(now - active.lastSeenAt)} ago.
        How much time should count?
      </p>
      <label className="field inline">
        <input
          type="number"
          min={0}
          max={maxMin}
          value={minutes}
          onChange={(e) => setMinutes(Math.min(maxMin, Math.max(0, Number(e.target.value) || 0)))}
        />
        <span>minutes (up to {maxMin})</span>
      </label>
      <div className="actions">
        <button onClick={() => apply(onFinish)}>Finish session</button>
        <button className="primary" onClick={() => apply(resume)}>Keep going</button>
      </div>
    </dialog>
  )
}
