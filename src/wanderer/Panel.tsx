import { useEffect, useMemo, useRef, useState } from 'react'
import { duration } from '../components'
import { useStore } from '../store'
import { Biome, type PointOfInterest, type Region, SIZE, distances, hash, tileIndex } from './generate'
import { MS_PER_TILE, type WandererSave, isSave, newSave, regionFor } from './save'

const WORLD_ID = 'wanderer'
const TILE = 8 // canvas pixels per tile; CSS scales it up crisply

const RUMOURS: Record<Biome, string> = {
  [Biome.Water]: 'Something by the water',
  [Biome.Grass]: 'Something across the grass',
  [Biome.Forest]: 'Something in the forest',
  [Biome.Hills]: 'Something in the hills',
}

const BIOME_NAMES: Record<Biome, string> = {
  [Biome.Water]: 'by the water',
  [Biome.Grass]: 'in the grasslands',
  [Biome.Forest]: 'in the forest',
  [Biome.Hills]: 'in the foothills',
}

export function WandererPanel() {
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  const saveWorld = useStore((s) => s.saveWorld)
  const valid = isSave(raw)

  // First visit (or a reset): create the world. An unreadable save is kept, not overwritten.
  useEffect(() => {
    if (raw === undefined) saveWorld(WORLD_ID, newSave())
  }, [raw, saveWorld])

  if (!valid) return raw === undefined ? null : <p className="muted">This world's save couldn't be read.</p>
  return <WandererMap save={raw} />
}

function WandererMap({ save }: { save: WandererSave }) {
  const saveWorld = useStore((s) => s.saveWorld)
  const region = regionFor(save)
  const [highlight, setHighlight] = useState<string>()
  const dist = useMemo(() => distances(region, save.position), [region, save.position])
  const isExplored = (p: { x: number; y: number }) => save.explored[tileIndex(p.x, p.y)] === '1'

  const destinations = region.pois
    .map((p) => ({ poi: p, steps: dist[tileIndex(p.x, p.y)] }))
    .filter((d) => d.steps > 0)
    .sort((a, b) => a.steps - b.steps)
  const exploredPct = Math.round((save.explored.split('1').length - 1) / (SIZE * SIZE) * 100)
  const here = region.tiles[tileIndex(save.position.x, save.position.y)] as Biome

  return (
    <div className="wanderer">
      <div className="map-frame">
        <MapCanvas region={region} save={save} highlight={highlight ?? save.destination} />
        <p className="muted small">
          Your traveler waits {BIOME_NAMES[here]}. {exploredPct}% of this region explored.
        </p>
      </div>
      <div>
        <h3 className="small muted">Destinations</h3>
        <ul className="destinations">
          {destinations.map(({ poi, steps }) => (
            <li
              key={poi.id}
              tabIndex={0}
              role="button"
              aria-pressed={save.destination === poi.id}
              onClick={() => saveWorld(WORLD_ID, { ...save, destination: save.destination === poi.id ? undefined : poi.id })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.currentTarget.click()
                }
              }}
              onMouseEnter={() => setHighlight(poi.id)}
              onMouseLeave={() => setHighlight(undefined)}
              onFocus={() => setHighlight(poi.id)}
              onBlur={() => setHighlight(undefined)}
            >
              <span>{isExplored(poi) ? poi.name : <span className="muted">{RUMOURS[poi.biome]}…</span>}</span>
              <span className="muted small">~{duration(Math.max(0, steps * MS_PER_TILE - (save.carryMs ?? 0)))}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

const COLORS: Record<Biome, [string, string]> = {
  [Biome.Water]: ['#2f5a78', '#33607f'],
  [Biome.Grass]: ['#6f9a4f', '#77a256'],
  [Biome.Forest]: ['#3f6b3c', '#447240'],
  [Biome.Hills]: ['#8a7d6b', '#918471'],
}

type Rect = [number, number, number, number]
const TREE: Rect[] = [[3, 1, 2, 1], [2, 2, 4, 1], [1, 3, 6, 2]]
const TRUNK: Rect = [3, 5, 2, 2]
const PEAK: Rect[] = [[3, 2, 2, 1], [2, 3, 4, 1], [1, 4, 6, 2]]

function MapCanvas({ region, save, highlight }: { region: Region; save: WandererSave; highlight?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const rects = (x: number, y: number, color: string, list: Rect[]) => {
      ctx.fillStyle = color
      for (const [rx, ry, w, h] of list) ctx.fillRect(x * TILE + rx, y * TILE + ry, w, h)
    }

    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const n = hash(region.seed + 7, x, y)
        if (save.explored[tileIndex(x, y)] !== '1') {
          ctx.fillStyle = n < 0.5 ? '#1a1930' : '#1d1c35'
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE)
          continue
        }
        const biome = region.tiles[tileIndex(x, y)] as Biome
        ctx.fillStyle = COLORS[biome][n < 0.5 ? 0 : 1]
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE)
        if (biome === Biome.Forest && n < 0.8) {
          rects(x, y, '#2b4d2c', TREE)
          rects(x, y, '#5a3e2b', [TRUNK])
        } else if (biome === Biome.Hills && n < 0.45) {
          rects(x, y, '#a89a85', PEAK)
          rects(x, y, '#e8e2d6', [PEAK[0]])
        } else if (biome === Biome.Water && n < 0.2) {
          rects(x, y, '#4a7b9b', [[2, 3, 3, 1]])
        } else if (biome === Biome.Grass && n < 0.25) {
          rects(x, y, '#8cb565', [[2, 4, 1, 2], [4, 3, 1, 3]])
        }
      }
    }

    for (const p of region.pois) drawPoi(ctx, p, save.explored[tileIndex(p.x, p.y)] === '1', p.id === highlight)

    // Traveler: a soft ring so it's easy to spot, then a tiny figure.
    const { x, y } = save.position
    ctx.strokeStyle = 'rgb(243 236 224 / 0.6)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(x * TILE + 4, y * TILE + 4, 7, 0, Math.PI * 2)
    ctx.stroke()
    rects(x, y, '#8a5a3c', [[1, 2, 2, 4]])
    rects(x, y, '#f2b880', [[3, 2, 3, 5]])
    rects(x, y, '#f3ece0', [[3, 0, 3, 2]])
  }, [region, save, highlight])

  return (
    <canvas
      ref={ref}
      className="map-canvas"
      width={SIZE * TILE}
      height={SIZE * TILE}
      role="img"
      aria-label="Map of the region. Explored land is shown; the rest is hidden in fog."
    />
  )
}

function drawPoi(ctx: CanvasRenderingContext2D, p: PointOfInterest, explored: boolean, highlighted: boolean) {
  const cx = p.x * TILE + 4, cy = p.y * TILE + 4
  if (highlighted) {
    ctx.strokeStyle = '#f2b880'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, 9, 0, Math.PI * 2)
    ctx.stroke()
  }
  if (explored) {
    // A small marker: dark outline, warm fill.
    ctx.fillStyle = '#2a1d12'
    ctx.fillRect(cx - 4, cy - 4, 8, 8)
    ctx.fillStyle = '#f2b880'
    ctx.fillRect(cx - 3, cy - 3, 6, 6)
    ctx.fillStyle = '#fff3dc'
    ctx.fillRect(cx - 1, cy - 1, 2, 2)
  } else {
    // A rumour of a place through the fog: a small '?' on a dim disc.
    ctx.fillStyle = '#2c2a4a'
    ctx.beginPath()
    ctx.arc(cx, cy, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#b3acdc'
    ctx.fillRect(cx - 2, cy - 3, 4, 1)
    ctx.fillRect(cx + 1, cy - 2, 1, 2)
    ctx.fillRect(cx - 1, cy, 2, 1)
    ctx.fillRect(cx - 1, cy + 2, 2, 1)
  }
}
