import { useEffect, useRef, useState } from 'react'
import { Candle } from '../candles'
import { AddCategory, BackArrow } from '../components'
import { PRESETS } from '../prefs'
import { goalMinutes } from '../quickStart'
import { useStore } from '../store'
import { type WorldDefinition, startAllowed, warmScene } from '../worlds'
import { WithCamp } from './WithCamp'

export function StartSession({ world, onCancel, onMap }: { world: WorldDefinition; onCancel: () => void; onMap: () => void }) {
  const all = useStore((s) => s.categories)
  const categories = all.filter((c) => !c.archived)
  const startSession = useStore((s) => s.startSession)
  const prefs = useStore((s) => s.prefs)
  const [categoryId, setCategoryId] = useState(() => categories.find((c) => c.id === prefs.categoryId)?.id)
  const [adding, setAdding] = useState(false)
  const addButton = useRef<HTMLButtonElement>(null)
  const closeAdd = () => {
    setAdding(false)
    addButton.current?.focus()
  }
  const [description, setDescription] = useState('')
  const save = useStore((s) => s.worldSaves[world.id])
  const goalMs = world.suggestedMs?.(save)
  const allowed = startAllowed(world, save)
  const destination = world.destinationName?.(save)
  const nextStop = world.nextDestinationName?.(save)
  const [duration, setDuration] = useState<number | 'open' | 'custom' | 'goal'>(
    prefs.duration === 'goal' ? (goalMs !== undefined ? 'goal' : 'open') : prefs.duration,
  )
  // Kept as typed, so the field can be cleared and retyped; the number used is read from it.
  const [customText, setCustomText] = useState('30')
  useEffect(() => warmScene(world), [world])
  const customMin = Math.min(600, Math.max(1, Math.round(Number(customText)) || 1))

  const minutes =
    duration === 'open' ? undefined : duration === 'custom' ? customMin : duration === 'goal' ? goalMinutes(goalMs ?? 0) : duration

  const begin = () =>
    startSession({
      categoryId,
      description: description.trim() || undefined,
      plannedMs: minutes && minutes * 60_000,
      ...(duration === 'goal' && { untilArrival: true }),
      worldId: world.id,
    })

  if (!allowed) {
    return (
      <WithCamp world={world} className="start">
        <button className="text back" onClick={onCancel}><BackArrow />Camp</button>
        <h1>Where to?</h1>
        <p>Your traveler needs somewhere to walk to first.</p>
        <button className="ember" onClick={onMap}>{world.startBlockedHint ?? 'Open the map'}</button>
      </WithCamp>
    )
  }

  return (
    <WithCamp world={world} className="start">
      <button className="text back" onClick={onCancel}><BackArrow />Camp</button>
      <h1>What's the plan?</h1>

      <fieldset>
        <legend className="sr-only">Activity</legend>
        <div className="chips picks">
          {[{ id: undefined, name: 'None' }, ...categories].map((c) => (
            <label key={c.id ?? 'none'} className="chip">
              <input type="radio" name="category" checked={categoryId === c.id} onChange={() => setCategoryId(c.id)} />
              {c.name}
            </label>
          ))}
          <button ref={addButton} className="chip chip-add" aria-label="Add an activity" aria-expanded={adding} onClick={() => setAdding(!adding)}>+ New</button>
        </div>
        {adding && (
          <div onKeyDown={(e) => e.key === 'Escape' && closeAdd()}>
            <AddCategory autoFocus onAdded={(id) => (setCategoryId(id), closeAdd())} />
          </div>
        )}
      </fieldset>

      <label className="field">
        <span>Add a note</span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && begin()} placeholder="Read my book" maxLength={80} enterKeyHint="go" />
      </label>

      <fieldset>
        <legend>How long?</legend>
        <div className="candles">
          {PRESETS.map((d) => (
            <label key={d} className="candle-pick">
              <input type="radio" name="duration" aria-label={`${d} minutes`} checked={duration === d} onChange={() => setDuration(d)} />
              <Candle tall={5 + Math.round(d * 0.42)} lit={duration === d} />
              <span aria-hidden="true">{d}</span>
            </label>
          ))}
        </div>
        <div className="chips lengths">
          {([...(goalMs !== undefined ? ['goal' as const] : []), 'open', 'custom'] as const).map((d) => (
            <label key={d} className="chip">
              <input type="radio" name="duration" checked={duration === d} onChange={() => setDuration(d)} />
              {d === 'open' ? 'Open-ended' : d === 'custom' ? 'Other' : `Until I arrive, ${goalMinutes(goalMs ?? 0)} min`}
            </label>
          ))}
        </div>
        {duration === 'custom' && (
          <label className="field inline">
            <input
              type="number"
              min={1}
              max={600}
              value={customText}
              aria-label="Length in minutes"
              onChange={(e) => setCustomText(e.target.value)}
              onBlur={() => setCustomText(String(customMin))}
            />
            <span>minutes</span>
          </label>
        )}
        {destination && <p className="meta">Heading to {destination}{nextStop && `, then ${nextStop}`}. You can stop early or keep going.</p>}
      </fieldset>

      <div className="page-foot">
        <button className="ember" onClick={begin}>Begin</button>
      </div>
    </WithCamp>
  )
}
