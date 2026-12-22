import { useEffect, useRef, useState } from 'react'
import { ActivityChips, dateText, duration } from '../components'
import { MAX_LOGGED_MIN } from '../history'
import type { CompletedSession } from '../session/engine'
import { useStore } from '../store'

/** Corrects a past session: its activity, note and length (never longer than it really lasted), or removes it. */
export function EditSession({ session, onClose }: { session: CompletedSession; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const all = useStore((s) => s.categories)
  const { updateSession, removeSession } = useStore.getState()
  // Archived categories stay hidden, except the one this session already has.
  const categories = all.filter((c) => !c.archived || c.id === session.categoryId)
  const [categoryId, setCategoryId] = useState(session.categoryId)
  const [description, setDescription] = useState(session.description ?? '')
  // Logged by hand: no timed span to stay within, and no journey behind it.
  const logged = !session.worldId
  const maxMin = logged ? MAX_LOGGED_MIN : Math.max(1, Math.ceil((session.endedAt - session.startedAt) / 60_000))
  const [text, setText] = useState(String(Math.round(session.creditedMs / 60_000)))
  const minutes = Math.min(maxMin, Math.max(0, Math.round(Number(text)) || 0))
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  const save = () => {
    // Untouched minutes keep the exact seconds rather than rounding them away.
    const lengthChanged = minutes !== Math.round(session.creditedMs / 60_000)
    updateSession(session.id, {
      categoryId,
      description: description.trim() || undefined,
      ...(lengthChanged && { creditedMs: minutes * 60_000 }),
    })
    onClose()
  }

  return (
    <dialog
      ref={ref}
      className="dialog edit-session"
      aria-labelledby="edit-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <h2 id="edit-title">{confirming ? 'Remove this session?' : 'Edit session'}</h2>
      <p className="muted small">
        {dateText(session.endedAt, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {duration(session.creditedMs)}
      </p>
      {confirming ? (
        <>
          <p>It leaves your history and its time leaves your totals. Your traveler's progress stays as it is.</p>
          <div className="actions">
            <button autoFocus onClick={() => setConfirming(false)}>Keep it</button>
            <button className="danger" onClick={() => (removeSession(session.id), onClose())}>Remove session</button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <fieldset>
            <legend>Activity</legend>
            <ActivityChips name="edit-category" categories={categories} value={categoryId} onChange={setCategoryId} />
          </fieldset>
          <label className="field">
            <span>Note <span className="muted">(optional)</span></span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={80} />
          </label>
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
            <span>minutes{!logged && ` (up to ${maxMin})`}</span>
          </label>
          {!logged && <p className="muted small">Shortening a session changes your totals only; the journey it walked stays.</p>}
          <div className="actions">
            <button type="button" className="text danger-text" onClick={() => setConfirming(true)}>Remove…</button>
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary">Save</button>
          </div>
        </form>
      )}
    </dialog>
  )
}
