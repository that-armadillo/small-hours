import type { CompletedSession } from '../session/engine'
import { Biome, type Point, distances, tileIndex } from './generate'
import { MS_PER_TILE, type WandererSave, isSave, regionFor, reveal } from './save'

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/**
 * Spends a finished session's time on steps toward the destination, one tile per MS_PER_TILE.
 * Pure: the same save and session always give the same result.
 */
export function travel(save: WandererSave, session: Pick<CompletedSession, 'id' | 'creditedMs'>): { save: WandererSave; events: string[] } {
  if (save.lastSessionId === session.id) return { save, events: [] }
  const total = (save.carryMs ?? 0) + session.creditedMs
  const base = { ...save, lastSessionId: session.id }
  const region = regionFor(save)
  const poi = region.pois.find((p) => p.id === save.destination)
  // Without a destination the time is banked for the next one.
  if (!poi) return { save: { ...base, destination: undefined, carryMs: total }, events: [] }

  // Walk downhill on distance-to-destination; STEPS order makes ties deterministic.
  const dist = distances(region, poi)
  let { x, y } = save.position
  let explored = save.explored
  let budget = Math.floor(total / MS_PER_TILE)
  let taken = 0
  while (budget > 0 && dist[tileIndex(x, y)] > 0) {
    const d = dist[tileIndex(x, y)]
    const next = STEPS.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).find(
      (p) => dist[tileIndex(p.x, p.y)] === d - 1 && p.x >= 0 && p.y >= 0 && p.x < region.size && p.y < region.size,
    )
    if (!next) break
    ;({ x, y } = next)
    explored = reveal(explored, next)
    budget--
    taken++
  }

  const arrived = dist[tileIndex(x, y)] === 0
  const events = taken ? [`Your traveler walked ${taken} ${taken === 1 ? 'tile' : 'tiles'}.`] : []
  if (arrived) events.push(`You reached ${poi.name}.`)
  return {
    save: {
      ...base,
      position: { x, y },
      explored,
      destination: arrived ? undefined : poi.id,
      // Unspent steps (after arriving) go back into the pot.
      carryMs: total - taken * MS_PER_TILE,
    },
    events,
  }
}

/** World hook: leaves unreadable saves untouched. */
export function creditSession(save: unknown, session: CompletedSession) {
  return isSave(save) ? travel(save, session) : { save, events: [] }
}

export interface Journey {
  biome: Biome
  /** Present while a destination is set, including the moment it is reached. */
  destination?: { name: string; known: boolean }
  arrived: boolean
  /** Tiles walked so far, and the length of the whole trip from the saved position. */
  stepsTaken: number
  totalSteps: number
}

/** Where an in-progress session would have the traveler. Same maths as travel(); nothing is saved. */
export function previewJourney(save: WandererSave, creditedMs: number): Journey {
  const region = regionFor(save)
  const out = travel(save, { id: 'preview', creditedMs }).save
  const biome = region.tiles[tileIndex(out.position.x, out.position.y)] as Biome
  const poi = region.pois.find((p) => p.id === save.destination)
  if (!poi) return { biome, arrived: false, stepsTaken: 0, totalSteps: 0 }
  const dist = distances(region, poi)
  const at = (p: Point) => dist[tileIndex(p.x, p.y)]
  const totalSteps = at(save.position)
  return {
    biome,
    destination: { name: poi.name, known: out.explored[tileIndex(poi.x, poi.y)] === '1' },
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
