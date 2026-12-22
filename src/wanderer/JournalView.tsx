import { dateText, duration, useCategoryName } from '../components'
import { routeHash } from '../route'
import type { CompletedSession } from '../session/engine'
import { useStore } from '../store'
import { newestFirst } from './journal'
import { tale, wayside } from './lore'
import { ACHIEVEMENTS, KEEPSAKES, collected, statsFor } from './rewards'
import { regionIndexOf } from './atlas'
import { regionFlavour } from './generate'
import { type WandererSave, isSave, regionFor, regionSeed } from './save'

const WORLD_ID = 'wanderer'

/** The character of the region a journal entry was written in, from its id prefix; no terrain is built. */
const characterOf = (save: WandererSave, poiId: string) => regionFlavour(regionSeed(save.seed, regionIndexOf(poiId))).character.noun

/** What the person was doing on the session that got there. Read from history, so later edits show and a removed session says nothing. */
export const whileDoing = (session: CompletedSession | undefined, categoryName: (id?: string) => string) =>
  [session?.categoryId && categoryName(session.categoryId), session?.description].filter(Boolean).join(' · ')

export function WandererJournal() {
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  const sessions = useStore((s) => s.sessions)
  const categoryName = useCategoryName()
  if (raw !== undefined && !isSave(raw)) return <p className="muted">This world's save couldn't be read.</p>
  const entries = newestFirst(isSave(raw) ? raw.journal : undefined)
  if (!isSave(raw)) return <p className="muted">Nothing written yet. Each place you reach will be noted here.</p>
  const s = statsFor(raw)
  const have = collected(raw.journal)
  const earned = ACHIEVEMENTS.filter((a) => a.earned(s)).length
  return (
    <>
      <p className="muted">
        {regionFor(raw).name} · {s.exploredPct}% of the map uncovered · {s.found} of {s.places} places spotted here · {s.reached} reached in all
      </p>
      <a className="text-link" href={routeHash({ view: 'atlas', worldId: WORLD_ID })}>
        {raw.past?.length ? `Region atlas · ${raw.past.length + 1} regions` : 'Region atlas'} <span aria-hidden="true">→</span>
      </a>
      <div className="journal-sections">
        <details name="journal">
          <summary>Places <span className="muted">{s.reached}</span></summary>
          {!entries.length && <p className="muted">Nothing written yet. Each place you reach will be noted here.</p>}
          <ul className="sessions">
            {entries.map((e) => {
              const happening = wayside(e.sessionId, e.poiId)
              const during = whileDoing(sessions.find((x) => x.id === e.sessionId), categoryName)
              return (
              <li key={e.poiId}>
                <span>
                  <strong>{e.name}</strong>
                  <span className="muted small tale">{tale(e.type, e.poiId, characterOf(raw, e.poiId))}</span>
                  {during && <span className="small tale">Meanwhile: {during}</span>}
                  {happening && <span className="small wayside">On the way: {happening}</span>}
                </span>
                <span className="muted">
                  {dateText(e.at, { month: 'short', day: 'numeric' })} · {duration(e.creditedMs)}
                </span>
              </li>
              )
            })}
          </ul>
        </details>
        <details name="journal">
          <summary>Keepsakes <span className="muted">{s.keepsakes}/{s.keepsakeKinds}</span></summary>
          <ul className="sessions">
            {have.map((t) => <li key={t}><span>{KEEPSAKES[t]}</span><span className="muted">{t.replaceAll('-', ' ')}</span></li>)}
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
