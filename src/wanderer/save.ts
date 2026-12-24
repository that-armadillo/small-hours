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
  /** POI id to walk on to after the destination. Only meaningful with a destination; absent when nothing is queued. */
  next?: string
  /** POI ids after `next`, in order: stops added on the map during a session. Absent when there are none. */
  later?: string[]
  /** Credited time not yet spent on a step (remainder, or banked while idle). */
  carryMs?: number
  /** Last session applied, so a session is never credited twice. */
  lastSessionId?: string
  /** Places reached, in order. Absent on saves from before the journal; they stay valid. */
  journal?: JournalEntry[]
  /** Chosen traveler palette id (cosmetic). Falls back to the default if it isn't unlocked. */
  palette?: string
  /** Which region the traveler is in, 0-based. Absent means the first; its seed is derived from `seed`. */
  region?: number
  /** One line per region already left behind, so achievements never un-earn. Absent until the first move. */
  past?: RegionSummary[]
}

export interface RegionSummary {
  pct: number
  found: number
  places: number
}

const isSummary = (v: unknown): v is RegionSummary =>
  !!v && ['pct', 'found', 'places'].every((k) => typeof (v as Record<string, unknown>)[k] === 'number')

export const REVEAL_RADIUS = 4
const START_RADIUS = 7
export const MS_PER_TILE = 60_000

/** Seed of the nth region. The first is the world seed itself, so saves from before regions are unchanged. */
export const regionSeed = (seed: number, index: number) =>
  index === 0 ? seed : Math.imul(seed ^ Math.imul(index, 0x9e3779b1), 0x85ebca6b) >>> 0

const cache = new Map<string, Region>()
/** The region the save is in, built by the save's own generator version so old saves never change under the player. */
export function regionFor(save: Pick<WandererSave, 'seed' | 'version' | 'region'>): Region {
  const index = save.region ?? 0
  const seed = regionSeed(save.seed, index)
  const key = `${save.version}:${seed}`
  let r = cache.get(key)
  if (!r) cache.set(key, (r = generateRegion(seed, index === 0 ? '' : `r${index}-`, save.version)))
  return r
}

/** The explored mask for a region the traveler has just arrived in. */
export const startMask = (start: Point) => reveal('0'.repeat(SIZE * SIZE), start, START_RADIUS)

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
  return { seed, version: GEN_VERSION, position: start, explored: startMask(start), carryMs: 0 }
}

/** Saves come from localStorage, so check the shape before trusting it. */
export function isSave(v: unknown): v is WandererSave {
  const s = v as WandererSave
  return (
    !!s && typeof s.seed === 'number' && typeof s.version === 'number' && typeof s.explored === 'string' &&
    s.explored.length === SIZE * SIZE && typeof s.position?.x === 'number' && typeof s.position?.y === 'number' &&
    (s.journal === undefined || (Array.isArray(s.journal) && s.journal.every(isEntry))) &&
    (s.later === undefined || (Array.isArray(s.later) && s.later.every((id) => typeof id === 'string'))) &&
    (s.palette === undefined || typeof s.palette === 'string') &&
    (s.region === undefined || (Number.isInteger(s.region) && s.region >= 0)) &&
    (s.past === undefined || (Array.isArray(s.past) && s.past.every(isSummary)))
  )
}
