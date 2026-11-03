import { useEffect, useState } from 'react'
import type { CompletedSession } from './session/engine'
import { useStore } from './store'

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

const pad = (n: number) => String(n).padStart(2, '0')

export function clock(ms: number) {
  const t = Math.floor(ms / 1000)
  const h = Math.floor(t / 3600)
  return h ? `${h}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}` : `${pad(Math.floor(t / 60))}:${pad(t % 60)}`
}

export function duration(ms: number) {
  if (ms < 1000) return '0 min'
  if (ms < 60_000) return `${Math.round(ms / 1000)} sec`
  const m = Math.round(ms / 60_000)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${pad(m % 60)}m`
}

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

export function SessionList({ sessions }: { sessions: CompletedSession[] }) {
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
            {new Date(s.endedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {duration(s.creditedMs)}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function AddCategory({ onAdded }: { onAdded?: (id: string) => void }) {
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
      <input aria-label="New category name" placeholder="New category…" value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" disabled={!name.trim()}>Add</button>
    </form>
  )
}
