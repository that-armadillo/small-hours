import { describe, expect, it } from 'vitest'
import type { CompletedSession } from '../session/engine'
import { distances, tileIndex } from './generate'
import { newestFirst } from './journal'
import { MS_PER_TILE, newSave, regionFor } from './save'
import { canStart, destinationName, moveOn, nextDestinationName, previewJourney, routeFrom, rumour, setDestination, setNext, timeToDestination, travel, weekRecap } from './travel'

const session = (id: string, steps: number, extraMs = 0): CompletedSession => ({
  id, worldId: 'wanderer', startedAt: 0, endedAt: 0, creditedMs: steps * MS_PER_TILE + extraMs,
})

const setup = () => {
  const save = newSave(1234)
  const region = regionFor(save)
  const dist = distances(region, save.position)
  const poi = region.pois.filter((p) => dist[tileIndex(p.x, p.y)] > 3)[0]
  return { save: { ...save, destination: poi.id }, poi, away: dist[tileIndex(poi.x, poi.y)] }
}

describe('travel', () => {
  it('moves one tile per minute toward the destination', () => {
    const { save, poi, away } = setup()
    const out = travel(save, session('a', 3)).save
    expect(distances(regionFor(save), poi)[tileIndex(out.position.x, out.position.y)]).toBe(away - 3)
    expect(out.destination).toBe(poi.id)
  })

  it('carries the remainder into the next session', () => {
    const { save } = setup()
    expect(travel(save, session('a', 1, 40_000)).save.carryMs).toBe(40_000)
    const next = travel({ ...save, carryMs: 40_000 }, session('b', 0, 20_000)).save
    expect(next.carryMs).toBe(0)
    expect(next.position).not.toEqual(save.position)
  })

  it('arrives, clears the destination and keeps unspent time', () => {
    const { save, poi, away } = setup()
    const { save: out, events } = travel(save, session('a', away + 2))
    expect(out.position).toEqual({ x: poi.x, y: poi.y })
    expect(out.destination).toBeUndefined()
    expect(out.carryMs).toBe(2 * MS_PER_TILE)
    expect(events.some((e) => e.includes(poi.name))).toBe(true)
  })

  it('says how much walking is left when the session ends short of the destination', () => {
    const { save, poi, away } = setup()
    const { events } = travel(save, session('a', 2, 20_000))
    expect(events).toContain(`About ${away - 2} min of walking left to ${rumour(poi.biome)}.`)
    expect(travel(save, session('b', away)).events.some((e) => e.includes('left to'))).toBe(false)
  })

  it('banks the time when there is no destination', () => {
    const { save } = setup()
    const out = travel({ ...save, destination: undefined }, session('a', 5)).save
    expect(out.position).toEqual(save.position)
    expect(out.carryMs).toBe(5 * MS_PER_TILE)
  })

  it('never credits the same session twice', () => {
    const { save } = setup()
    const once = travel(save, session('a', 2)).save
    expect(travel(once, session('a', 2)).save).toBe(once)
  })

  it('reveals fog along the path', () => {
    const { save } = setup()
    const out = travel(save, session('a', 6)).save
    expect(out.explored.split('1').length).toBeGreaterThan(save.explored.split('1').length)
  })
})

describe('previewJourney', () => {
  it('reports progress without changing the save', () => {
    const { save, poi, away } = setup()
    const before = JSON.stringify(save)
    const j = previewJourney(save, 2 * MS_PER_TILE)
    expect(j).toMatchObject({ arrived: false, stepsTaken: 2, totalSteps: away })
    expect(j.destination?.name).toBe(poi.name)
    expect(JSON.stringify(save)).toBe(before)
  })

  it('marks arrival and still names the destination', () => {
    const { save, poi, away } = setup()
    const j = previewJourney(save, (away + 5) * MS_PER_TILE)
    expect(j).toMatchObject({ arrived: true, stepsTaken: away })
    expect(j.destination).toEqual({ id: poi.id, name: poi.name, known: true, type: poi.type, biome: poi.biome })
  })

  it('has no destination when none is chosen', () => {
    const { save } = setup()
    const j = previewJourney({ ...save, destination: undefined }, 5 * MS_PER_TILE)
    expect(j.destination).toBeUndefined()
    expect(j.arrived).toBe(false)
  })
})

describe('timeToDestination', () => {
  it('is the remaining travel time, less banked time', () => {
    const { save, away } = setup()
    expect(timeToDestination(save)).toBe(away * MS_PER_TILE)
    expect(timeToDestination({ ...save, carryMs: 30_000 })).toBe(away * MS_PER_TILE - 30_000)
  })

  it('is undefined with no destination', () => {
    expect(timeToDestination({ ...setup().save, destination: undefined })).toBeUndefined()
  })
})

describe('routeFrom', () => {
  it('is a connected walk of the right length that ends at the destination', () => {
    const { save, poi, away } = setup()
    const path = routeFrom(regionFor(save), save.position, poi)
    expect(path).toHaveLength(away)
    expect(path.at(-1)).toEqual({ x: poi.x, y: poi.y })
    const all = [save.position, ...path]
    for (let i = 1; i < all.length; i++) {
      expect(Math.abs(all[i].x - all[i - 1].x) + Math.abs(all[i].y - all[i - 1].y)).toBe(1)
    }
  })
})

describe('canStart', () => {
  it('needs a destination, and not an unreadable save', () => {
    const { save, poi } = setup()
    expect(canStart(undefined)).toBe(false)
    expect(canStart(newSave(1234))).toBe(false)
    expect(canStart(save)).toBe(true)
    expect(destinationName(newSave(1234))).toBeUndefined()
    expect(destinationName(save)).toBe(rumour(poi.biome))
    expect(destinationName({ ...save, explored: '1'.repeat(save.explored.length) })).toBe(poi.name)
  })

  it('is blocked again after arriving', () => {
    const { save, away } = setup()
    const out = travel(save, session('a', away)).save
    expect(out.destination).toBeUndefined()
    expect(canStart(out)).toBe(false)
  })
})

describe('weekly recap lines', () => {
  const week = { start: 1000, end: 2000 }
  const session = (creditedMs: number) => ({ id: 'x', worldId: 'wanderer', startedAt: 0, endedAt: 1500, creditedMs })
  it('gives distance at a tile a minute and the places reached that week', () => {
    const save = {
      ...newSave(1234),
      journal: [
        { poiId: 'a', name: 'The Old Village', type: 'village' as const, biome: 1 as const, at: 1500, creditedMs: 1, sessionId: 's1' },
        { poiId: 'b', name: 'Too Early', type: 'cave' as const, biome: 3 as const, at: 500, creditedMs: 1, sessionId: 's2' },
      ],
    }
    expect(weekRecap(save, week, [session(30 * 60_000), session(12.5 * 60_000)])).toEqual([
      'About 42 tiles walked', '1 place reached: The Old Village',
    ])
  })
  it('says nothing for an unreadable save and no walking', () => {
    expect(weekRecap('broken', week, [session(10_000)])).toEqual([])
  })
})

describe('a queued next stop', () => {
  const queued = () => {
    const { save, poi, away } = setup()
    const region = regionFor(save)
    const dist = distances(region, poi)
    const next = region.pois.find((p) => p.id !== poi.id && dist[tileIndex(p.x, p.y)] > 3)!
    return { save: setNext(save, next.id), poi, away, next, onward: dist[tileIndex(next.x, next.y)] }
  }

  it('walks on after arriving, spending the spare time', () => {
    const { save, poi, away, next, onward } = queued()
    const { save: out, events } = travel(save, session('a', away + 2, 30_000))
    expect(out).toMatchObject({ destination: next.id, next: undefined, carryMs: 30_000 })
    expect(distances(regionFor(save), next)[tileIndex(out.position.x, out.position.y)]).toBe(onward - 2)
    expect(out.journal?.map((e) => e.poiId)).toEqual([poi.id])
    expect(events[0]).toBe(`Your traveler walked ${away + 2} tiles.`)
    expect(canStart(out)).toBe(true)
  })

  it('can reach both in one session, journals both once, and banks the rest', () => {
    const { save, poi, away, next, onward } = queued()
    const out = travel(save, session('a', away + onward + 3)).save
    expect(out).toMatchObject({ position: { x: next.x, y: next.y }, destination: undefined, next: undefined, carryMs: 3 * MS_PER_TILE })
    expect(out.journal?.map((e) => e.poiId)).toEqual([poi.id, next.id])
    expect(newestFirst(out.journal).map((e) => e.poiId)).toEqual([next.id, poi.id])
    expect(travel({ ...out, lastSessionId: 'z' }, session('a', 1)).save.journal).toHaveLength(2)
  })

  it('leaves the queue alone while the first stop is still ahead', () => {
    const { save, poi, next } = queued()
    expect(travel(save, session('a', 1)).save).toMatchObject({ destination: poi.id, next: next.id })
  })

  it('previews standing at the first stop, then the walk onward', () => {
    const { save, poi, away, next, onward } = queued()
    expect(previewJourney(save, 2 * MS_PER_TILE)).toMatchObject({ arrivals: 0, arrived: false, destination: { id: poi.id }, next: rumour(next.biome) })
    expect(previewJourney(save, away * MS_PER_TILE)).toMatchObject({ arrivals: 1, arrived: true, destination: { id: poi.id }, reached: { id: poi.id } })
    const on = previewJourney(save, (away + 1) * MS_PER_TILE)
    expect(on).toMatchObject({ arrivals: 1, arrived: false, destination: { id: next.id }, stepsTaken: 1, totalSteps: onward })
    expect(on.next).toBeUndefined()
    expect(previewJourney(save, (away + onward) * MS_PER_TILE)).toMatchObject({ arrivals: 2, arrived: true, destination: { id: next.id } })
  })

  it('edits the queue sensibly', () => {
    const { save, poi, next } = queued()
    expect(nextDestinationName(save)).toBe(rumour(next.biome))
    expect(setDestination(save, undefined)).toMatchObject({ destination: next.id, next: undefined })
    expect(setDestination(save, next.id)).toMatchObject({ destination: next.id, next: undefined })
    expect(setNext(save, poi.id)).toBe(save)
    expect(setNext(save, undefined).next).toBeUndefined()
    expect(moveOn({ ...save, explored: '1'.repeat(save.explored.length) }).next).toBeUndefined()
  })
})
