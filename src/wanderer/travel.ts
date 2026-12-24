import { duration } from '../format'
import type { CompletedSession } from '../session/engine'
import { Biome, GEN_VERSION, type PointOfInterest, type PoiType, type Point, type Region, SIZE, distances, tileIndex } from './generate'
import { recordArrival } from './journal'
import { wayside } from './lore'
import { exploredPercent, foundPois, rewardEvents, statsFor } from './rewards'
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

/** The ids of the places the traveler is bound for, in order: the destination, then the stops queued after it. */
export const stopIds = (save: Pick<WandererSave, 'destination' | 'next' | 'later'>): string[] =>
  [...new Set([save.destination, save.next, ...(save.later ?? [])])].filter((id) => id !== undefined)

const stopsOf = (region: Region, save: WandererSave): PointOfInterest[] =>
  stopIds(save).flatMap((id) => region.pois.find((p) => p.id === id) ?? [])

const withStops = (save: WandererSave, [destination, next, ...later]: string[]): WandererSave => ({
  ...save, destination, next, later: later.length ? later : undefined,
})

/** Heads for a place. Clearing the destination moves the queued stops up; picking a queued stop takes it out of the queue. */
export function setDestination(save: WandererSave, id: string | undefined): WandererSave {
  const queue = stopIds(save).slice(1)
  return withStops(save, id === undefined ? queue : [id, ...queue.filter((q) => q !== id)])
}

/** Queues (or clears) the stop after the destination. Needs a destination, and can't be the same place. */
export function setNext(save: WandererSave, id: string | undefined): WandererSave {
  if (!save.destination || id === save.destination) return save
  const later = stopIds(save).slice(2).filter((q) => q !== id)
  return withStops(save, [save.destination, ...(id === undefined ? [] : [id]), ...later])
}

/**
 * A pick on the map during a session: adds a stop at the end, or takes out one that is still queued.
 * `live` is the save as the running session has it now. A stop already reached, or being walked to, is left alone:
 * the journey is worked out again from the start of the session, so removing one would move the traveler.
 */
export function toggleStop(stored: WandererSave, live: WandererSave, id: string): WandererSave {
  const ids = stopIds(stored)
  if (!ids.includes(id)) return withStops(stored, [...ids, id])
  return stopIds(live).indexOf(id) > 0 ? withStops(stored, ids.filter((s) => s !== id)) : stored
}

/**
 * Spends a finished session's time on steps toward the destination, then toward each queued stop, one tile per MS_PER_TILE.
 * Pure: the same save and session always give the same result.
 */
export function travel(save: WandererSave, session: Pick<CompletedSession, 'id' | 'creditedMs'> & { endedAt?: number }): { save: WandererSave; events: string[] } {
  if (save.lastSessionId === session.id) return { save, events: [] }
  const total = (save.carryMs ?? 0) + session.creditedMs
  const base = { ...save, lastSessionId: session.id }
  const region = regionFor(save)
  const stops = stopsOf(region, save)
  // Without a destination the time is banked for the next one.
  if (!stops.length) return { save: { ...withStops(base, []), carryMs: total }, events: spareEvents(total) }

  // A session already in the journal has had its arrivals written, even if lastSessionId has moved on.
  const recorded = save.journal?.some((e) => e.sessionId === session.id)
  let { position, explored, journal } = save
  let left = total
  let walked = 0
  let reached = 0
  const events: string[] = []
  for (const poi of stops) {
    const path = routeFrom(region, position, poi)
    const taken = Math.min(path.length, Math.floor(left / MS_PER_TILE))
    for (const p of path.slice(0, taken)) explored = reveal(explored, p)
    if (taken) position = { x: path[taken - 1].x, y: path[taken - 1].y }
    left -= taken * MS_PER_TILE
    walked += taken
    if (taken < path.length) {
      // Say how the trip stands, so a short session still shows where it got the traveler.
      const known = explored[tileIndex(poi.x, poi.y)] === '1'
      events.push(`About ${duration((path.length - taken) * MS_PER_TILE - left)} of walking left to ${known ? poi.name : rumour(poi.biome)}.`)
      break
    }
    reached++
    events.push(`You reached ${poi.name}.`)
    const happening = wayside(session.id, poi.id)
    if (happening) events.push(happening)
    if (!recorded) journal = recordArrival(journal, poi, session)
  }
  if (walked) events.unshift(`Your traveler walked ${walked} ${walked === 1 ? 'tile' : 'tiles'}.`)
  if (reached === stops.length) events.push(...spareEvents(left))
  const next: WandererSave = {
    ...withStops(base, stops.slice(reached).map((p) => p.id)),
    position,
    explored,
    // Unspent steps (after the last stop) go back into the pot.
    carryMs: left,
    journal,
  }
  if (!canMoveOn(save) && canMoveOn(next)) events.push('The road to a new region is open.')
  return { save: next, events: [...events, ...rewardEvents(save, next)] }
}

/** Says that time was left over with nowhere to walk, so the next trip starting further along is no surprise. */
const spareEvents = (ms: number) => (ms < MS_PER_TILE ? [] : [`${duration(ms)} of walking saved for your next trip.`])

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
  /** Standing at `destination`. With another stop queued this lasts until the first step onward, about a minute. */
  arrived: boolean
  /** Tiles walked so far, and the length of the whole walk to `destination` from the saved position or the stop before it. */
  stepsTaken: number
  totalSteps: number
  /** Stops reached so far this session, and the latest of them. */
  arrivals: number
  reached?: PointOfInterest
  /** The stop after `destination`, as it should be shown. */
  next?: string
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
  const stops = stopsOf(region, save)
  if (!stops.length) return { biome, nearWater: near, arrived: false, stepsTaken: 0, totalSteps: 0, arrivals: 0 }
  const arrivals = stops.length - stopsOf(region, out).length
  const reached: PointOfInterest | undefined = stops[arrivals - 1]
  const arrived = !!reached && reached.x === out.position.x && reached.y === out.position.y
  const leg = arrived ? arrivals - 1 : arrivals
  const poi = stops[leg]
  const dist = distances(region, poi)
  const at = (p: Point) => dist[tileIndex(p.x, p.y)]
  const totalSteps = at(leg > 0 ? stops[leg - 1] : save.position)
  const known = (p: Point) => out.explored[tileIndex(p.x, p.y)] === '1'
  const next = stops[leg + 1]
  return {
    biome,
    nearWater: near,
    destination: { id: poi.id, name: poi.name, known: known(poi), type: poi.type, biome: poi.biome },
    arrived,
    stepsTaken: totalSteps - at(out.position),
    totalSteps,
    arrivals,
    reached,
    next: next && (known(next) ? next.name : rumour(next.biome)),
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

/** Name of a place on this save's map; unexplored places stay a mystery, as on the map. */
function placeName(save: unknown, which: 'destination' | 'next'): string | undefined {
  if (!isSave(save) || !save[which]) return undefined
  const poi = regionFor(save).pois.find((p) => p.id === save[which])
  return poi && (save.explored[tileIndex(poi.x, poi.y)] === '1' ? poi.name : rumour(poi.biome))
}
export const destinationName = (save: unknown) => placeName(save, 'destination')
/** Name of the stop queued after the destination, and how many follow it. */
export function nextDestinationName(save: unknown): string | undefined {
  const name = placeName(save, 'next')
  const more = isSave(save) ? stopIds(save).length - 2 : 0
  return name && more > 0 ? `${name} and ${more} more` : name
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

/**
 * Reaching every place also opens the road: the walks between them uncover less than MOVE_ON_PCT in most regions,
 * and in a few no walk at all can uncover that much.
 */
export const canMoveOn = (save: WandererSave) => {
  if (exploredPercent(save.explored) >= MOVE_ON_PCT) return true
  const { reachedHere, places } = statsFor(save)
  return reachedHere === places
}

/**
 * Leaves the current region for a freshly generated one. Journal, keepsakes and spare time carry over;
 * only the map, position, destination and queued stop start again. There is no way back.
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
    next: undefined,
    later: undefined,
  }
}
