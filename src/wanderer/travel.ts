import { duration } from '../format'
import type { CompletedSession } from '../session/engine'
import { Biome, GEN_VERSION, type PointOfInterest, type PoiType, type Point, type Region, SIZE, distances, tileIndex } from './generate'
import { recordArrival } from './journal'
import { wayside } from './lore'
import { exploredPercent, foundPois, rewardEvents } from './rewards'
import { MS_PER_TILE, type WandererSave, isSave, regionFor, reveal, startMask } from './save'

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/** The tiles the traveler walks from `from` to `to`, excluding `from`. Walks downhill on distance-to-destination; STEPS order makes ties deterministic. */
export function routeFrom(region: Region, from: Point, to: PointOfInterest): Point[] {
  const dist = distances(region, to)
  const path: Point[] = []
  let at = from
  for (let d = dist[tileIndex(at.x, at.y)]; d > 0; d--) {
    const next = STEPS.map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy })).find(
      (p) => p.x >= 0 && p.y >= 0 && p.x < SIZE && p.y < SIZE && dist[tileIndex(p.x, p.y)] === d - 1,
    )
    if (!next) break
    path.push(next)
    at = next
  }
  return path
}

/**
 * Spends a finished session's time on steps toward the destination, one tile per MS_PER_TILE.
 * Pure: the same save and session always give the same result.
 */
export function travel(save: WandererSave, session: Pick<CompletedSession, 'id' | 'creditedMs'> & { endedAt?: number }): { save: WandererSave; events: string[] } {
  if (save.lastSessionId === session.id) return { save, events: [] }
  const total = (save.carryMs ?? 0) + session.creditedMs
  const base = { ...save, lastSessionId: session.id }
  const region = regionFor(save)
  const poi = region.pois.find((p) => p.id === save.destination)
  // Without a destination the time is banked for the next one.
  if (!poi) return { save: { ...base, destination: undefined, carryMs: total }, events: [] }

  const path = routeFrom(region, save.position, poi)
  const taken = Math.min(path.length, Math.floor(total / MS_PER_TILE))
  let explored = save.explored
  for (const p of path.slice(0, taken)) explored = reveal(explored, p)
  const { x, y } = taken ? path[taken - 1] : save.position

  const arrived = taken === path.length
  const events = taken ? [`Your traveler walked ${taken} ${taken === 1 ? 'tile' : 'tiles'}.`] : []
  if (arrived) {
    events.push(`You reached ${poi.name}.`)
    const happening = wayside(session.id, poi.id)
    if (happening) events.push(happening)
  }
  else {
    // Say how the trip stands, so a short session still shows where it got the traveler.
    const known = explored[tileIndex(poi.x, poi.y)] === '1'
    const leftMs = path.length * MS_PER_TILE - total
    events.push(`About ${duration(leftMs)} of walking left to ${known ? poi.name : rumour(poi.biome)}.`)
  }
  const next: WandererSave = {
    ...base,
    position: { x, y },
    explored,
    destination: arrived ? undefined : poi.id,
    // Unspent steps (after arriving) go back into the pot.
    carryMs: total - taken * MS_PER_TILE,
    journal: arrived ? recordArrival(save.journal, poi, session) : save.journal,
  }
  return { save: next, events: [...events, ...rewardEvents(save, next)] }
}

/** World hook: leaves unreadable saves untouched. */
export function creditSession(save: unknown, session: CompletedSession) {
  return isSave(save) ? travel(save, session) : { save, events: [] }
}

export interface Journey {
  biome: Biome
  /** Open water within a couple of tiles, close enough to hear a creek or shore. */
  nearWater: boolean
  /** Present while a destination is set, including the moment it is reached. */
  destination?: { id: string; name: string; known: boolean; type: PoiType; biome: Biome }
  arrived: boolean
  /** Tiles walked so far, and the length of the whole trip from the saved position. */
  stepsTaken: number
  totalSteps: number
}

const WATER_HEARD = 2
const nearWater = (region: Region, p: Point) => {
  for (let dy = -WATER_HEARD; dy <= WATER_HEARD; dy++)
    for (let dx = -WATER_HEARD; dx <= WATER_HEARD; dx++) {
      const x = p.x + dx
      const y = p.y + dy
      if (x >= 0 && y >= 0 && x < SIZE && y < SIZE && region.tiles[tileIndex(x, y)] === Biome.Water) return true
    }
  return false
}

/** Where an in-progress session would have the traveler. Same maths as travel(); nothing is saved. */
export function previewJourney(save: WandererSave, creditedMs: number): Journey {
  const region = regionFor(save)
  const out = travel(save, { id: 'preview', creditedMs }).save
  const biome = region.tiles[tileIndex(out.position.x, out.position.y)] as Biome
  const near = nearWater(region, out.position)
  const poi = region.pois.find((p) => p.id === save.destination)
  if (!poi) return { biome, nearWater: near, arrived: false, stepsTaken: 0, totalSteps: 0 }
  const dist = distances(region, poi)
  const at = (p: Point) => dist[tileIndex(p.x, p.y)]
  const totalSteps = at(save.position)
  return {
    biome,
    nearWater: near,
    destination: { id: poi.id, name: poi.name, known: out.explored[tileIndex(poi.x, poi.y)] === '1', type: poi.type, biome: poi.biome },
    arrived: at(out.position) === 0,
    stepsTaken: totalSteps - at(out.position),
    totalSteps,
  }
}

/** Credited time still needed to reach the chosen destination, or undefined when none is set. */
export function timeToDestination(save: WandererSave): number | undefined {
  const region = regionFor(save)
  const poi = region.pois.find((p) => p.id === save.destination)
  if (!poi) return undefined
  const steps = distances(region, poi)[tileIndex(save.position.x, save.position.y)]
  return steps > 0 ? Math.max(0, steps * MS_PER_TILE - (save.carryMs ?? 0)) : undefined
}

export const suggestedMs = (save: unknown) => (isSave(save) ? timeToDestination(save) : undefined)

/** A Wanderer session needs somewhere to go: a chosen destination that hasn't been reached yet. */
export const canStart = (save: unknown) => suggestedMs(save) !== undefined

const RUMOURS: Record<Biome, string> = {
  [Biome.Water]: 'something by the water',
  [Biome.Grass]: 'something across the grass',
  [Biome.Forest]: 'something in the forest',
  [Biome.Hills]: 'something in the hills',
}

/** How an unexplored place is described, on the map and wherever it is the destination. */
export const rumour = (biome: Biome) => RUMOURS[biome]

/** Name of the chosen destination; unexplored places stay a mystery, as on the map. */
export function destinationName(save: unknown): string | undefined {
  if (!isSave(save)) return undefined
  const poi = regionFor(save).pois.find((p) => p.id === save.destination)
  return poi && (save.explored[tileIndex(poi.x, poi.y)] === '1' ? poi.name : rumour(poi.biome))
}

/**
 * Home's weekly recap lines. Distance is credited time at one tile a minute, so it is "about": time with no
 * destination is banked rather than walked. Places come from journal arrivals in the week.
 */
export function weekRecap(save: unknown, week: { start: number; end: number }, sessions: CompletedSession[]): string[] {
  const lines: string[] = []
  const tiles = Math.floor(sessions.reduce((t, s) => t + s.creditedMs, 0) / MS_PER_TILE)
  if (tiles) lines.push(`About ${tiles} ${tiles === 1 ? 'tile' : 'tiles'} walked`)
  const reached = (isSave(save) ? save.journal ?? [] : []).filter((e) => e.at >= week.start && e.at < week.end)
  if (reached.length) lines.push(`${reached.length === 1 ? '1 place' : `${reached.length} places`} reached: ${reached.map((e) => e.name).join(', ')}`)
  return lines
}

/** Share of a region that must be uncovered before the road onward opens. */
export const MOVE_ON_PCT = 50

export const canMoveOn = (save: WandererSave) => exploredPercent(save.explored) >= MOVE_ON_PCT

/**
 * Leaves the current region for a freshly generated one. Journal, keepsakes and spare time carry over;
 * only the map, position and destination start again. There is no way back.
 * The new region is built by the current generator (GEN_VERSION), so older saves meet new kinds of place
 * from their next region on; the one they are in never changes.
 */
export function moveOn(save: WandererSave): WandererSave {
  if (!canMoveOn(save)) return save
  const here = regionFor(save)
  const index = (save.region ?? 0) + 1
  const next = regionFor({ ...save, region: index, version: GEN_VERSION })
  return {
    ...save,
    version: GEN_VERSION,
    region: index,
    past: [...(save.past ?? []), { pct: exploredPercent(save.explored), found: foundPois(save, here.pois).length, places: here.pois.length }],
    position: next.start,
    explored: startMask(next.start),
    destination: undefined,
  }
}
