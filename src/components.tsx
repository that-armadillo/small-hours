import { type CSSProperties, useEffect, useState } from 'react'
import type { CompletedSession } from './session/engine'
import { type ActivityCategory, useStore } from './store'

export function BackArrow() {
  return (
    <svg width="18" height="18" viewBox="0 0 9 9" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
      <path d="M0 4h1v-1h1v-1h1v-1h1v2h5v3h-5v2h-1v-1h-1v-1h-1v-1h-1z" />
    </svg>
  )
}

/** Progress as footprints: the lit ones are walked. */
export function Trail({ label, value, valueText }: { label: string; value: number; valueText?: string }) {
  const at = Math.min(1, Math.max(0, value))
  return (
    <div className="trail" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)} aria-valuetext={valueText}>
      <div style={{ '--at': at } as CSSProperties} />
    </div>
  )
}

export { clock, dateText, duration } from './format'
import { dateText, duration } from './format'

export const totalMs = (sessions: CompletedSession[]) => sessions.reduce((t, s) => t + s.creditedMs, 0)

export function useCategoryName() {
  const categories = useStore((s) => s.categories)
  return (id?: string) => categories.find((c) => c.id === id)?.name ?? 'No activity'
}

/** Re-renders every second and immediately when the tab becomes visible again. */
export function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}

/** One day's sessions: what, for how long, and when it ended. */
export function SessionList({ sessions, onEdit }: { sessions: CompletedSession[]; onEdit: (s: CompletedSession) => void }) {
  const categoryName = useCategoryName()
  return (
    <ul className="sessions">
      {sessions.map((s) => (
        <li key={s.id}>
          <span>
            {categoryName(s.categoryId)}
            <span className="note">{[s.description, dateText(s.endedAt, { hour: 'numeric', minute: '2-digit' })].filter(Boolean).join(', ')}</span>
          </span>
          <span>{duration(s.creditedMs)}</span>
          <button className="text" aria-label={`Edit ${categoryName(s.categoryId)} session, ${duration(s.creditedMs)}`} onClick={() => onEdit(s)}>Edit</button>
        </li>
      ))}
    </ul>
  )
}

/** Radio chips for an activity, "None" first. */
export function ActivityChips({ name, categories, value, onChange }: { name: string; categories: ActivityCategory[]; value?: string; onChange: (id?: string) => void }) {
  return (
    <div className="chips picks">
      {[{ id: undefined, name: 'None' }, ...categories].map((c) => (
        <label key={c.id ?? 'none'} className="chip">
          <input type="radio" name={name} checked={value === c.id} onChange={() => onChange(c.id)} />
          {c.name}
        </label>
      ))}
    </div>
  )
}

export function AddCategory({ onAdded, autoFocus }: { onAdded?: (id: string) => void; autoFocus?: boolean }) {
  const addCategory = useStore((s) => s.addCategory)
  const [name, setName] = useState('')
  return (
    <form
      className="inline-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        onAdded?.(addCategory(name.trim()))
        setName('')
      }}
    >
      <input autoFocus={autoFocus} aria-label="New activity" placeholder="New activity" value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" disabled={!name.trim()}>Add</button>
    </form>
  )
}
