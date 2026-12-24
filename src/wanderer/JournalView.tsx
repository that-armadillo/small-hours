import { useEffect, useRef, useState } from 'react'
import { dateText, duration, useCategoryName } from '../components'
import { routeHash } from '../route'
import type { CompletedSession } from '../session/engine'
import { useStore } from '../store'
import { newestFirst, regionIndexOf } from './journal'
import { tale, wayside } from './lore'
import { ACHIEVEMENTS, KEEPSAKES, collected, statsFor } from './rewards'
import { type PoiType, regionFlavour } from './generate'
import { ICON_H, ICON_W, placeIcon } from './placeIcons'
import { type WandererSave, isSave, regionFor, regionSeed } from './save'

const WORLD_ID = 'wanderer'

/** The character of the region a journal entry was written in, from its id prefix; no terrain is built. */
const characterOf = (save: WandererSave, poiId: string) => regionFlavour(regionSeed(save.seed, regionIndexOf(poiId))).character.noun

/** What the person was doing on the session that got there. Read from history, so later edits show and a removed session says nothing. */
export const whileDoing = (session: CompletedSession | undefined, categoryName: (id?: string) => string) =>
  [session?.categoryId && categoryName(session.categoryId), session?.description].filter(Boolean).join(', ')

function PlaceIcon({ type }: { type: PoiType }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const { data, w, h } = placeIcon(type)
    ref.current?.getContext('2d')?.putImageData(new ImageData(data, w, h), 0, 0)
  }, [type])
  return <canvas ref={ref} className="place-icon" width={ICON_W} height={ICON_H} aria-hidden="true" />
}

const TABS = [['places', 'Places'], ['keepsakes', 'Keepsakes'], ['achievements', 'Achievements']] as const

/** What the traveler has found. All at once on a computer; a part at a time on a phone, where `tab` picks which. */
export function WandererJournal() {
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  const sessions = useStore((s) => s.sessions)
  const categoryName = useCategoryName()
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('places')
  if (!isSave(raw)) {
    return (
      <>
        <h1>Journal</h1>
        <p className="prose">{raw === undefined ? 'Nothing written yet. Each place you reach is noted here.' : "This world's save couldn't be read."}</p>
      </>
    )
  }
  const entries = newestFirst(raw.journal)
  const s = statsFor(raw)
  const have = collected(raw.journal)
  const earned = ACHIEVEMENTS.filter((a) => a.earned(s))
  return (
    <>
      <h1>Journal</h1>
      <p className="prose">
        {regionFor(raw).name}, {s.exploredPct}% explored. {s.found} of its {s.places} places spotted.{' '}
        <a href={routeHash({ view: 'atlas', worldId: WORLD_ID })}>{raw.past?.length ? `All ${raw.past.length + 1} regions` : 'Region atlas'}</a>
      </p>
      <div className="tabs" role="group" aria-label="Part of the journal">
        {TABS.map(([id, name]) => <button key={id} className="text" aria-pressed={tab === id} onClick={() => setTab(id)}>{name}</button>)}
      </div>
      <div className="journal" data-tab={tab}>
        <section className="places">
          <h2>{s.reached} {s.reached === 1 ? 'place' : 'places'} reached</h2>
          {!entries.length && <p className="prose">Nothing written yet. Each place you reach is noted here.</p>}
          <ul>
            {entries.map((e) => {
              const happening = wayside(e.sessionId, e.poiId)
              const during = whileDoing(sessions.find((x) => x.id === e.sessionId), categoryName)
              return (
                <li key={e.poiId}>
                  <PlaceIcon type={e.type} />
                  <div>
                    <h3>{e.name}</h3>
                    <p className="prose">{tale(e.type, e.poiId, characterOf(raw, e.poiId))}{happening && ` On the way: ${happening}`}</p>
                    <p className="meta">{[dateText(e.at, { month: 'short', day: 'numeric' }), duration(e.creditedMs), during].filter(Boolean).join(', ')}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
        <div>
          <section className="keepsakes">
            <h2>Keepsakes, {s.keepsakes} of {s.keepsakeKinds}</h2>
            {!have.length && <p className="prose">Each kind of place gives one keepsake the first time you reach it.</p>}
            <ul>
              {have.map((t) => <li key={t}>{KEEPSAKES[t]}</li>)}
            </ul>
          </section>
          <section className="achievements">
            <h2>Achievements, {earned.length} of {ACHIEVEMENTS.length}</h2>
            <ul>
              {ACHIEVEMENTS.map((a) => {
                const got = earned.includes(a)
                return <li key={a.id} className={got ? undefined : 'is-locked'}><h3>{got ? a.name : 'Not yet'}</h3><p className="meta">{a.hint}{!got && a.progress && ` ${a.progress(s).have} of ${a.progress(s).of} so far.`}</p></li>
              })}
            </ul>
          </section>
        </div>
      </div>
    </>
  )
}
