import { useEffect, useRef, useState } from 'react'
import { ActivityChips } from '../components'
import { MAX_LOGGED_MIN } from '../history'
import { useStore } from '../store'

/** A time as a datetime-local field wants it: local, to the minute. */
const fieldTime = (t: number) => {
  const d = new Date(t)
  return new Date(t - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

/** Adds a session that was never timed. It counts in History only: it belongs to no world, so nothing there moves. */
export function LogSession({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const categories = useStore((s) => s.categories).filter((c) => !c.archived)
  const logSession = useStore((s) => s.logSession)
  const [categoryId, setCategoryId] = useState<string>()
  const [description, setDescription] = useState('')
  const [ended, setEnded] = useState(() => fieldTime(Date.now()))
  const [text, setText] = useState('30')
  const minutes = Math.min(MAX_LOGGED_MIN, Math.max(1, Math.round(Number(text)) || 1))

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className="dialog edit-session"
      aria-labelledby="log-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <h2 id="log-title">Log a session</h2>
      <p className="muted small">For time you forgot to start. It joins your history and totals; your traveler stays where they are.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          logSession({ categoryId, description: description.trim() || undefined, endedAt: new Date(ended).getTime(), creditedMs: minutes * 60_000 })
          onClose()
        }}
      >
        <fieldset>
          <legend>Activity</legend>
          <ActivityChips name="log-category" categories={categories} value={categoryId} onChange={setCategoryId} />
        </fieldset>
        <label className="field">
          <span>Note <span className="muted">(optional)</span></span>
          <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={80} />
        </label>
        <label className="field">
          <span>Finished</span>
          <input type="datetime-local" required value={ended} max={fieldTime(Date.now())} onChange={(e) => setEnded(e.target.value)} />
        </label>
        <label className="field inline">
          <input
            type="number"
            min={1}
            max={MAX_LOGGED_MIN}
            value={text}
            aria-label="Length in minutes"
            onChange={(e) => setText(e.target.value)}
            onBlur={() => setText(String(minutes))}
          />
          <span>minutes</span>
        </label>
        <div className="actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary">Add session</button>
        </div>
      </form>
    </dialog>
  )
}
