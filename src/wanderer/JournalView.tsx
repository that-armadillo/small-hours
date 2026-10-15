import { duration } from '../components'
import { useStore } from '../store'
import { newestFirst } from './journal'
import { isSave } from './save'

const WORLD_ID = 'wanderer'

/** Places the traveler has reached, newest first. Read-only. */
export function WandererJournal() {
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  if (raw !== undefined && !isSave(raw)) return <p className="muted">This world's save couldn't be read.</p>
  const entries = newestFirst(isSave(raw) ? raw.journal : undefined)
  if (!entries.length) return <p className="muted">Nothing written yet. Each place you reach will be noted here.</p>
  return (
    <ul className="sessions">
      {entries.map((e) => (
        <li key={e.poiId}>
          <span><strong>{e.name}</strong></span>
          <span className="muted">
            {new Date(e.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {duration(e.creditedMs)}
          </span>
        </li>
      ))}
    </ul>
  )
}
