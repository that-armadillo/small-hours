import { type JournalEntry, isEntry } from './journal'
import { GEN_VERSION, type Point, type Region, SIZE, generateRegion, tileIndex } from './generate'

/** Player progress only. Terrain is regenerated from seed + version, never stored. */
export interface WandererSave {
  seed: number
  version: number
  position: Point
  /** One char per tile, '1' = explored. shortcut: ~4KB string; pack into a bitset if regions multiply. */
  explored: string
  /** POI id the traveler is heading for. */
  destination?: string
  /** Credited time not yet spent on a step (remainder, or banked while idle). */
  carryMs?: number
  /** Last session applied, so a session is never credited twice. */
  lastSessionId?: string
  /** Places reached, in order. Absent on saves from before the journal; they stay valid. */
  journal?: JournalEntry[]
  /** Chosen traveler palette id (cosmetic). Falls back to the default if it isn't unlocked. */
  palette?: string
}

export const REVEAL_RADIUS = 4
const START_RADIUS = 7
export const MS_PER_TILE = 60_000

const cache = new Map<number, Region>()
export function regionFor(save: WandererSave): Region {
  let r = cache.get(save.seed)
  if (!r) cache.set(save.seed, (r = generateRegion(save.seed)))
  return r
}

export function reveal(explored: string, at: Point, radius = REVEAL_RADIUS): string {
  const chars = explored.split('')
  for (let y = at.y - radius; y <= at.y + radius; y++) {
    for (let x = at.x - radius; x <= at.x + radius; x++) {
      if (x >= 0 && y >= 0 && x < SIZE && y < SIZE && (x - at.x) ** 2 + (y - at.y) ** 2 <= radius * radius + 1) {
        chars[tileIndex(x, y)] = '1'
      }
    }
  }
  return chars.join('')
}

export function newSave(seed = crypto.getRandomValues(new Uint32Array(1))[0]): WandererSave {
  const start = generateRegion(seed).start
  // A wider first clearing so a new world doesn't open on an empty map.
  return { seed, version: GEN_VERSION, position: start, explored: reveal('0'.repeat(SIZE * SIZE), start, START_RADIUS), carryMs: 0 }
}

/** Saves come from localStorage, so check the shape before trusting it. */
export function isSave(v: unknown): v is WandererSave {
  const s = v as WandererSave
  return (
    !!s && typeof s.seed === 'number' && typeof s.version === 'number' && typeof s.explored === 'string' &&
    s.explored.length === SIZE * SIZE && typeof s.position?.x === 'number' && typeof s.position?.y === 'number' &&
    (s.journal === undefined || (Array.isArray(s.journal) && s.journal.every(isEntry))) &&
    (s.palette === undefined || typeof s.palette === 'string')
  )
}
