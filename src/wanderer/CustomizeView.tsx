import { useStore } from '../store'
import { PALETTES, paletteFor, unlockedPalettes } from './cosmetics'
import { Biome } from './generate'
import { isSave } from './save'

const WORLD_ID = 'wanderer'

const LAND: Partial<Record<Biome, string>> = {
  [Biome.Grass]: 'the grasslands',
  [Biome.Forest]: 'the forest',
  [Biome.Hills]: 'the hills',
}

/** Cloak colour picker. Colours only; locked ones say how to unlock them. */
export function WandererCustomize() {
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  const saveWorld = useStore((s) => s.saveWorld)
  if (!isSave(raw)) return <p className="muted">Your traveler will appear here once the map is drawn.</p>
  const open = new Set(unlockedPalettes(raw.journal).map((p) => p.id))
  const current = paletteFor(raw).id

  return (
    <div className="customize">
      <p id="cloak-label" className="customize-label">Cloak</p>
      <div className="palette-row" role="group" aria-labelledby="cloak-label">
        {PALETTES.map((p) => {
          const locked = !open.has(p.id)
          return (
            <button
              key={p.id}
              className="chip palette"
              disabled={locked}
              aria-pressed={locked ? undefined : current === p.id}
              onClick={() => saveWorld(WORLD_ID, { ...raw, palette: p.id })}
            >
              <span>{p.name}</span>
              {locked && <span className="small">Locked · reach a place in {p.biome === undefined ? 'new lands' : LAND[p.biome]}</span>}
            </button>
          )
        })}
      </div>
      <p className="muted small">A new colour appears the first time you reach a new kind of land.</p>
    </div>
  )
}
