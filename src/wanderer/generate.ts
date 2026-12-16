// Deterministic region generation. Same seed + GEN_VERSION must always produce the same region.
// Never change output for an existing version; add a new version instead.

/** 1: the original 15 kinds of place. 2: adds six more (inn, well, mushroom ring, lodge, waterfall, shepherd's hut). */
export const GEN_VERSION = 2
export const SIZE = 64

export const Biome = { Water: 0, Grass: 1, Forest: 2, Hills: 3 } as const
export type Biome = (typeof Biome)[keyof typeof Biome]

export type PoiType =
  | 'watchtower' | 'ruins' | 'village' | 'campsite' | 'windmill' | 'orchard'
  | 'clearing' | 'shrine' | 'ancient-tree' | 'hermitage' | 'pond'
  | 'cave' | 'overlook' | 'standing-stones' | 'hot-spring'
  // Version 2 onward:
  | 'inn' | 'well' | 'mushroom-ring' | 'lodge' | 'waterfall' | 'shepherd-hut'

export interface PointOfInterest {
  id: string
  type: PoiType
  name: string
  x: number
  y: number
  biome: Biome
}

export interface Point {
  x: number
  y: number
}

export interface Region {
  seed: number
  size: number
  tiles: Uint8Array
  start: Point
  pois: PointOfInterest[]
  /** Derived from the seed: "The Quiet Meadows". */
  name: string
  /** The kind of country it is, the last word of its name: "Meadows". */
  character: Character
}

/** Hash of (seed, x, y) → [0, 1). */
export function hash(seed: number, x: number, y: number) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t)

function valueNoise(seed: number, x: number, y: number, scale: number) {
  const gx = x / scale, gy = y / scale
  const x0 = Math.floor(gx), y0 = Math.floor(gy)
  const tx = smooth(gx - x0), ty = smooth(gy - y0)
  const a = hash(seed, x0, y0), b = hash(seed, x0 + 1, y0)
  const c = hash(seed, x0, y0 + 1), d = hash(seed, x0 + 1, y0 + 1)
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty
}

const fractal = (seed: number, x: number, y: number) =>
  0.6 * valueNoise(seed, x, y, 16) + 0.3 * valueNoise(seed + 1, x, y, 8) + 0.1 * valueNoise(seed + 2, x, y, 4)

export const tileIndex = (x: number, y: number) => y * SIZE + x
export const walkable = (r: Region, x: number, y: number) =>
  x >= 0 && y >= 0 && x < SIZE && y < SIZE && r.tiles[tileIndex(x, y)] !== Biome.Water

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/** Steps from `from` to every tile (4-directional, uniform cost); -1 = unreachable. */
export function distances(r: Region, from: Point): Int32Array {
  const dist = new Int32Array(SIZE * SIZE).fill(-1)
  dist[tileIndex(from.x, from.y)] = 0
  const queue = [from]
  for (let i = 0; i < queue.length; i++) {
    const { x, y } = queue[i]
    const d = dist[tileIndex(x, y)]
    for (const [dx, dy] of STEPS) {
      const nx = x + dx, ny = y + dy
      if (walkable(r, nx, ny) && dist[tileIndex(nx, ny)] < 0) {
        dist[tileIndex(nx, ny)] = d + 1
        queue.push({ x: nx, y: ny })
      }
    }
  }
  return dist
}

const POI_TYPES: Record<Exclude<Biome, 0>, PoiType[]> = {
  [Biome.Grass]: ['ruins', 'village', 'campsite', 'watchtower', 'windmill', 'orchard'],
  [Biome.Forest]: ['clearing', 'shrine', 'ancient-tree', 'hermitage', 'pond'],
  [Biome.Hills]: ['cave', 'overlook', 'watchtower', 'standing-stones', 'hot-spring'],
}
/** Kinds added in version 2, appended so a version-1 region still picks from exactly its old lists. */
const POI_TYPES_V2: Record<Exclude<Biome, 0>, PoiType[]> = {
  [Biome.Grass]: ['inn', 'well'],
  [Biome.Forest]: ['mushroom-ring', 'lodge'],
  [Biome.Hills]: ['waterfall', 'shepherd-hut'],
}
const poiTypes = (biome: Exclude<Biome, 0>, version: number) =>
  version >= 2 ? [...POI_TYPES[biome], ...POI_TYPES_V2[biome]] : POI_TYPES[biome]

const NOUNS: Record<PoiType, string> = {
  watchtower: 'Watchtower', ruins: 'Ruins', village: 'Village', campsite: 'Campsite', windmill: 'Windmill', orchard: 'Orchard',
  clearing: 'Clearing', shrine: 'Shrine', 'ancient-tree': 'Elder Tree', hermitage: 'Hermitage', pond: 'Pond',
  cave: 'Cave', overlook: 'Overlook', 'standing-stones': 'Standing Stones', 'hot-spring': 'Hot Spring',
  inn: 'Inn', well: 'Well', 'mushroom-ring': 'Mushroom Ring', lodge: 'Lodge', waterfall: 'Falls', 'shepherd-hut': "Shepherd's Hut",
}

const ADJECTIVES = [
  'Old', 'Mossy', 'Quiet', 'Hollow', 'Amber', 'Windswept', 'Forgotten', 'Willow', 'Silver', 'Lantern', 'Sleepy', 'Fernlit',
  'Gentle', 'Moonlit', 'Hidden', 'Crooked', 'Golden', 'Drowsy', 'Thistle', 'Dewy', 'Patient', 'Wandering', 'Hushed', 'Cinder',
]

/** Second name shape: "Watchtower of the Reeds". */
const OF_THE = [
  'Reeds', 'Heron', 'Lantern', 'Morning', 'Long Grass', 'Last Light', 'Thrush', 'Brambles',
  'Slow River', 'Fox', 'Harvest', 'Wind', 'Owl', 'Evening', 'Lark', 'Mist',
]

/** Each region leans toward one kind of country: its favoured kinds turn up three times as often. */
export type Character = 'Meadows' | 'Hollows' | 'Heights' | 'Marches'

const CHARACTERS: { noun: Character; favoured: PoiType[] }[] = [
  // Version-2 kinds at the end of each list: they only weigh in where they can be picked at all.
  { noun: 'Meadows', favoured: ['village', 'windmill', 'orchard', 'well'] },
  { noun: 'Hollows', favoured: ['shrine', 'hermitage', 'pond', 'clearing', 'mushroom-ring'] },
  { noun: 'Heights', favoured: ['overlook', 'standing-stones', 'cave', 'hot-spring', 'waterfall', 'shepherd-hut'] },
  { noun: 'Marches', favoured: ['ruins', 'watchtower', 'campsite', 'inn', 'lodge'] },
]

const REGION_ADJECTIVES = ['Quiet', 'Long', 'Amber', 'Hushed', 'Green', 'Far', 'Slow', 'Pale']

const POI_COUNT = 10
const POI_SPACING = 7

/** A region's name and character, without building its terrain. On its own stream, so it never shifts where places fall. */
export function regionFlavour(seed: number) {
  const flavour = mulberry32(seed ^ 0x5bd1e995)
  const character = CHARACTERS[Math.floor(flavour() * CHARACTERS.length)]
  return { name: `The ${REGION_ADJECTIVES[Math.floor(flavour() * REGION_ADJECTIVES.length)]} ${character.noun}`, character }
}

/**
 * `idPrefix` keeps place ids unique across regions; the first region uses none, so its ids never change.
 * `version` is the save's GEN_VERSION: places fall on the same tiles (same ids) in every version, and a
 * version-1 region keeps its old kinds and names exactly.
 */
export function generateRegion(seed: number, idPrefix = '', version = GEN_VERSION): Region {
  const tiles = new Uint8Array(SIZE * SIZE)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const elevation = fractal(seed, x, y)
      const moisture = fractal(seed + 100, x, y)
      tiles[tileIndex(x, y)] =
        elevation < 0.36 ? Biome.Water : elevation > 0.62 ? Biome.Hills : moisture > 0.52 ? Biome.Forest : Biome.Grass
    }
  }
  const { name, character } = regionFlavour(seed)
  const region: Region = { seed, size: SIZE, tiles, start: { x: 0, y: 0 }, pois: [], name, character: character.noun }

  // Start in the largest connected landmass (never a lone island), on its tile nearest the centre.
  const seen = new Uint8Array(SIZE * SIZE)
  let largest: Int32Array | undefined
  let largestSize = 0
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || tiles[i] === Biome.Water) continue
    const reach = distances(region, { x: i % SIZE, y: Math.floor(i / SIZE) })
    let size = 0
    reach.forEach((d, j) => {
      if (d >= 0) {
        seen[j] = 1
        size++
      }
    })
    if (size > largestSize) {
      largestSize = size
      largest = reach
    }
  }
  let best = Infinity
  largest?.forEach((d, i) => {
    const x = i % SIZE, y = Math.floor(i / SIZE)
    const c = (x - SIZE / 2) ** 2 + (y - SIZE / 2) ** 2
    if (d >= 0 && c < best) {
      best = c
      region.start = { x, y }
    }
  })

  // Places only go where the traveler can actually walk to, spread out, with at least one close by.
  const dist = distances(region, region.start)
  const rand = mulberry32(seed)
  const candidates: (Point & { d: number })[] = []
  for (let i = 0; i < dist.length; i++) if (dist[i] >= 6) candidates.push({ x: i % SIZE, y: Math.floor(i / SIZE), d: dist[i] })
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
  }
  const nearFirst = candidates.findIndex((c) => c.d >= 8 && c.d <= 12)
  if (nearFirst > 0) candidates.unshift(...candidates.splice(nearFirst, 1))

  const adjectives = [...ADJECTIVES]
  const ofThe = [...OF_THE]
  for (const c of candidates) {
    if (region.pois.length >= POI_COUNT) break
    if (region.pois.some((p) => Math.max(Math.abs(p.x - c.x), Math.abs(p.y - c.y)) < POI_SPACING)) continue
    const biome = tiles[tileIndex(c.x, c.y)] as Exclude<Biome, 0>
    const types = poiTypes(biome, version).flatMap((t) => (character.favoured.includes(t) ? [t, t, t] : [t]))
    const type = types[Math.floor(rand() * types.length)]
    const pool = rand() < 0.35 ? ofThe : adjectives
    const word = pool.splice(Math.floor(rand() * pool.length), 1)[0]
    const name = pool === ofThe ? `${NOUNS[type]} of the ${word}` : `The ${word} ${NOUNS[type]}`
    region.pois.push({ id: `${idPrefix}poi-${c.x}-${c.y}`, type, name, x: c.x, y: c.y, biome })
  }
  return region
}
