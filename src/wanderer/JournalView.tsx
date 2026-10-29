import { duration } from '../components'
import { useStore } from '../store'
import { newestFirst } from './journal'
import { tale } from './lore'
import { ACHIEVEMENTS, KEEPSAKES, collected, statsFor } from './rewards'
import { type WandererSave, isSave, regionFor } from './save'

const WORLD_ID = 'wanderer'

/** Places the traveler has reached, newest first. Read-only. */
/** Journal entries keep their region in the id prefix ("r2-poi-3-4"); the first region has none. */
const regionOf = (save: WandererSave, poiId: string) =>
  regionFor({ ...save, region: Number(/^r(\d+)-/.exec(poiId)?.[1] ?? 0) })

export function WandererJournal() {
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  if (raw !== undefined && !isSave(raw)) return <p className="muted">This world's save couldn't be read.</p>
  const entries = newestFirst(isSave(raw) ? raw.journal : undefined)
  if (!isSave(raw)) return <p className="muted">Nothing written yet. Each place you reach will be noted here.</p>
  const s = statsFor(raw)
  const have = collected(raw.journal)
  const earned = ACHIEVEMENTS.filter((a) => a.earned(s)).length
  return (
    <>
      <p className="muted">
        {regionFor(raw).name} · {s.exploredPct}% of the map uncovered · {s.found} of {s.places} places spotted · {s.reached} reached
      </p>
      <div className="journal-sections">
        <details name="journal" open={entries.length > 0}>
          <summary>Places <span className="muted">{s.reached}</span></summary>
          {!entries.length && <p className="muted">Nothing written yet. Each place you reach will be noted here.</p>}
          <ul className="sessions">
            {entries.map((e) => (
              <li key={e.poiId}>
                <span>
                  <strong>{e.name}</strong>
                  <span className="muted small tale">{tale(e.type, e.poiId, regionOf(raw, e.poiId).character)}</span>
                </span>
                <span className="muted">
                  {new Date(e.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {duration(e.creditedMs)}
                </span>
              </li>
            ))}
          </ul>
        </details>
        <details name="journal">
          <summary>Keepsakes <span className="muted">{s.keepsakes}/{s.keepsakeKinds}</span></summary>
          <ul className="sessions">
            {have.map((t) => <li key={t}><span>{KEEPSAKES[t]}</span><span className="muted">{t.replace('-', ' ')}</span></li>)}
            {!have.length && <li className="muted">Each kind of place gives one keepsake the first time you reach it.</li>}
          </ul>
        </details>
        <details name="journal">
          <summary>Achievements <span className="muted">{earned}/{ACHIEVEMENTS.length}</span></summary>
          <ul className="sessions achievements">
            {ACHIEVEMENTS.map((a) => {
              const got = a.earned(s)
              return <li key={a.id} className={got ? undefined : 'muted'}><span>{got ? a.name : '???'}</span><span className="muted">{a.hint}</span></li>
            })}
          </ul>
        </details>
      </div>
    </>
  )
}
