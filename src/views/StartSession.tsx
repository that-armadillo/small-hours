import { useEffect, useRef, useState } from 'react'
import { AddCategory } from '../components'
import { PRESETS } from '../prefs'
import { goalMinutes } from '../quickStart'
import { useStore } from '../store'
import { type WorldDefinition, startAllowed, warmScene } from '../worlds'

export function StartSession({ world, onCancel }: { world: WorldDefinition; onCancel: () => void }) {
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
    allowed && startSession({
      categoryId,
      description: description.trim() || undefined,
      plannedMs: minutes && minutes * 60_000,
      ...(duration === 'goal' && { untilArrival: true }),
      worldId: world.id,
    })

  if (!allowed) {
    return (
      <div className="start">
        <h2>Start a session</h2>
        <p>{world.startBlockedHint ?? 'Not ready to start yet.'}</p>
        <div className="actions">
          <button className="primary" onClick={onCancel}>Back to {world.name}</button>
        </div>
      </div>
    )
  }

  return (
    <div className="start">
      <button className="text back" onClick={onCancel}>← {world.name}</button>
      <h2 className="start-title">Start a session</h2>
      {destination && <p className="start-destination">Heading to <strong>{destination}</strong>{nextStop && <>, then <strong>{nextStop}</strong></>}</p>}

      <fieldset>
        <legend>Activity</legend>
        <div className="chips">
          {[{ id: undefined, name: 'None' }, ...categories].map((c) => (
            <label key={c.id ?? 'none'} className="chip">
              <input type="radio" name="category" checked={categoryId === c.id} onChange={() => setCategoryId(c.id)} />
              {c.name}
            </label>
          ))}
          <button ref={addButton} className="chip chip-add" aria-label="Add a category" aria-expanded={adding} onClick={() => setAdding(!adding)}>+ Add</button>
        </div>
        {adding && (
          <div onKeyDown={(e) => e.key === 'Escape' && closeAdd()}>
            <AddCategory autoFocus onAdded={(id) => (setCategoryId(id), closeAdd())} />
          </div>
        )}
      </fieldset>

      <label className="field">
        <span>What are you doing? <span className="muted">(optional)</span></span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && begin()} placeholder="Read my book" maxLength={80} enterKeyHint="go" />
      </label>

      <fieldset>
        <legend>Duration</legend>
        <div className="chips">
          {([...(goalMs !== undefined ? ['goal' as const] : []), 'open', ...PRESETS, 'custom'] as const).map((d) => (
            <label key={d} className="chip">
              <input type="radio" name="duration" checked={duration === d} onChange={() => setDuration(d)} />
              {d === 'open' ? 'Open-ended' : d === 'custom' ? 'Custom' : d === 'goal' ? `Until I arrive (~${goalMinutes(goalMs ?? 0)} min)` : `${d} min`}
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
              aria-label="Custom length in minutes"
              onChange={(e) => setCustomText(e.target.value)}
              onBlur={() => setCustomText(String(customMin))}
            />
            <span>minutes</span>
          </label>
        )}
        <p className="muted small">Planned time is a gentle guide. You can keep going or stop at any time.</p>
      </fieldset>

      <div className="actions">
        <button className="text" onClick={onCancel}>Cancel</button>
        <button
          className="primary big"
          disabled={!allowed}
          onClick={begin}
        >
          Begin
        </button>
      </div>
    </div>
  )
}
