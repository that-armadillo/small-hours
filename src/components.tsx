import { useEffect, useState } from 'react'
import type { CompletedSession } from './session/engine'
import { type ActivityCategory, useStore } from './store'

/** Labelled progress bar. The fill eases between updates, so it moves smoothly instead of ticking. */
export function Bar({ label, value, max, valueText }: { label: string; value: number; max: number; valueText?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className="meter">
      <span className="meter-label">{label}</span>
      <div className="meter-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-valuetext={valueText}>
        <div className="meter-fill" style={{ width: `${pct}%` }} />
      </div>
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

/** `when` picks what each row shows beside the length: the day (default) or, inside a day's group, the time. */
export function SessionList({ sessions, when = 'date', onEdit }: { sessions: CompletedSession[]; when?: 'date' | 'time'; onEdit?: (s: CompletedSession) => void }) {
  const categoryName = useCategoryName()
  if (!sessions.length) return <p className="muted">Nothing here yet. Your first session will appear here.</p>
  return (
    <ul className="sessions">
      {sessions.map((s) => (
        <li key={s.id}>
          <span>
            <strong>{categoryName(s.categoryId)}</strong>
            {s.description && <span className="muted"> · {s.description}</span>}
          </span>
          <span className="muted">
            {when === 'time'
              ? dateText(s.endedAt, { hour: 'numeric', minute: '2-digit' })
              : dateText(s.endedAt, { month: 'short', day: 'numeric' })}{' '}
            · {duration(s.creditedMs)}
            {onEdit && (
              <button className="text row-edit" aria-label={`Edit ${categoryName(s.categoryId)} session, ${duration(s.creditedMs)}`} onClick={() => onEdit(s)}>
                Edit
              </button>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Radio chips for an activity, "None" first. */
export function ActivityChips({ name, categories, value, onChange }: { name: string; categories: ActivityCategory[]; value?: string; onChange: (id?: string) => void }) {
  return (
    <div className="chips">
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
      <input autoFocus={autoFocus} aria-label="New category name" placeholder="New category…" value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" disabled={!name.trim()}>Add</button>
    </form>
  )
}
