import { useState } from 'react'
import { BurntCandle } from '../candles'
import { duration, totalMs, useCategoryName } from '../components'
import type { CompletedSession } from '../session/engine'
import { useStore } from '../store'
import { worlds } from '../worlds'
import { WithCamp } from './WithCamp'

interface Props {
  session: CompletedSession
  events: string[]
  onClose: () => void
  /** Present while the session can still be taken back. Returns false if that's no longer possible. */
  onUndo?: () => unknown
}

export function Summary({ session, events, onClose, onUndo }: Props) {
  const sessions = useStore((s) => s.sessions)
  const updateSession = useStore((s) => s.updateSession)
  const categoryName = useCategoryName()
  const reached = session.plannedMs !== undefined && session.creditedMs >= session.plannedMs
  const world = worlds.find((w) => w.id === session.worldId)
  const live = sessions.find((s) => s.id === session.id) ?? session
  const [note, setNote] = useState(live.description ?? '')

  return (
    <WithCamp world={world} className="summary">
      <BurntCandle />
      <h1>{duration(session.creditedMs).replace(/^1 min$/, '1 minute').replace(/ min$/, ' minutes')},<br />well spent.</h1>
      <p className="summary-activity">
        {session.categoryId ? categoryName(session.categoryId) : 'No activity'}
        {reached && ', all the way to the planned time'}
      </p>
      <label className="field">
        <span>Note</span>
        <input
          type="text"
          value={note}
          placeholder="What did you do?"
          onChange={(e) => {
            setNote(e.target.value)
            updateSession(session.id, { description: e.target.value.trim() })
          }}
          onBlur={() => setNote((n) => n.trim())}
        />
      </label>
      {events.length > 0 && (
        <ul className="summary-events">
          {events.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}
      <p className="prose">That makes {duration(totalMs(sessions))} in all.</p>
      <div className="page-foot">
        <button className="ember" autoFocus onClick={onClose}>{world ? 'Back to camp' : 'Done'}</button>
        {onUndo && <p>Not done yet? <button className="text" onClick={onUndo}>Keep going</button></p>}
      </div>
    </WithCamp>
  )
}
