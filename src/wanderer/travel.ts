import type { CompletedSession } from '../session/engine'
import { distances, tileIndex } from './generate'
import { MS_PER_TILE, type WandererSave, isSave, regionFor, reveal } from './save'

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/**
 * Spends a finished session's time on steps toward the destination, one tile per MS_PER_TILE.
 * Pure: the same save and session always give the same result.
 */
export function travel(save: WandererSave, session: CompletedSession): { save: WandererSave; events: string[] } {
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
