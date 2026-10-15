import { useState } from 'react'
import { AddCategory } from '../components'
import { useStore } from '../store'
import type { WorldDefinition } from '../worlds'

const PRESETS = [10, 15, 25, 45, 60]

export function StartSession({ world, onCancel }: { world: WorldDefinition; onCancel: () => void }) {
  const categories = useStore((s) => s.categories)
  const startSession = useStore((s) => s.startSession)
  const [categoryId, setCategoryId] = useState<string>()
  const [description, setDescription] = useState('')
  const save = useStore((s) => s.worldSaves[world.id])
  const goalMs = world.suggestedMs?.(save)
  const [duration, setDuration] = useState<number | 'open' | 'custom' | 'goal'>(goalMs ? 'goal' : 'open')
  const [customMin, setCustomMin] = useState(30)

  const minutes =
    duration === 'open' ? undefined : duration === 'custom' ? customMin : duration === 'goal' ? Math.ceil((goalMs ?? 0) / 60_000) : duration

  return (
    <div className="start">
      <h2>Start a session</h2>

      <fieldset>
        <legend>Activity</legend>
        <div className="chips">
          {[{ id: undefined, name: 'None' }, ...categories].map((c) => (
            <label key={c.id ?? 'none'} className="chip">
              <input type="radio" name="category" checked={categoryId === c.id} onChange={() => setCategoryId(c.id)} />
              {c.name}
            </label>
          ))}
        </div>
        <AddCategory onAdded={setCategoryId} />
      </fieldset>

      <label className="field">
        <span>What are you doing? <span className="muted">(optional)</span></span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Read my book" />
      </label>

      <fieldset>
        <legend>Duration</legend>
        <div className="chips">
          {([...(goalMs ? ['goal' as const] : []), 'open', ...PRESETS, 'custom'] as const).map((d) => (
            <label key={d} className="chip">
              <input type="radio" name="duration" checked={duration === d} onChange={() => setDuration(d)} />
              {d === 'open' ? 'Open-ended' : d === 'custom' ? 'Custom' : d === 'goal' ? `Until I arrive (~${Math.ceil((goalMs ?? 0) / 60_000)} min)` : `${d} min`}
            </label>
          ))}
        </div>
        {duration === 'custom' && (
          <label className="field inline">
            <input
              type="number"
              min={1}
              max={600}
              value={customMin}
              onChange={(e) => setCustomMin(Math.max(1, Number(e.target.value) || 1))}
            />
            <span>minutes</span>
          </label>
        )}
        <p className="muted small">Planned time is a gentle guide. You can keep going or stop at any time.</p>
      </fieldset>

      <p className="muted">World: <strong>{world.name}</strong></p>

      <div className="actions">
        <button className="ghost" onClick={onCancel}>Cancel</button>
        <button
          className="primary"
          onClick={() =>
            startSession({
              categoryId,
              description: description.trim() || undefined,
              plannedMs: minutes && minutes * 60_000,
              worldId: world.id,
            })
          }
        >
          Begin
        </button>
      </div>
    </div>
  )
}
