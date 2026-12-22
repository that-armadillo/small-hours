import { describe, expect, it } from 'vitest'
import type { CompletedSession } from '../session/engine'
import { distances, tileIndex } from './generate'
import { newestFirst, recordArrival } from './journal'
import { MS_PER_TILE, isSave, newSave, regionFor } from './save'
import { travel } from './travel'

const setup = () => {
  const save = newSave(1234)
  const region = regionFor(save)
  const dist = distances(region, save.position)
  const poi = region.pois.filter((p) => dist[tileIndex(p.x, p.y)] > 3)[0]
  return { save: { ...save, destination: poi.id }, poi, away: dist[tileIndex(poi.x, poi.y)], region }
}
const session = (id: string, steps: number, endedAt = 1000): CompletedSession => ({
  id, worldId: 'wanderer', startedAt: 0, endedAt, creditedMs: steps * MS_PER_TILE,
})

describe('journal', () => {
  it('records an arrival with place, date, credited time and session', () => {
    const { save, poi, away } = setup()
    const out = travel(save, session('a', away, 5000)).save
    expect(out.journal).toEqual([
      { poiId: poi.id, name: poi.name, type: poi.type, biome: poi.biome, at: 5000, creditedMs: away * MS_PER_TILE, sessionId: 'a' },
    ])
    expect(isSave(out)).toBe(true)
  })

  it('writes nothing for a partial journey', () => {
    const { save } = setup()
    expect(travel(save, session('a', 1)).save.journal ?? []).toEqual([])
  })

  it('does not duplicate when the same session is applied again', () => {
    const { save, away } = setup()
    const once = travel(save, session('a', away)).save
    expect(travel(once, session('a', away)).save.journal).toHaveLength(1)
  })

  it('records a place once, and nothing from a repeated session even if lastSessionId has moved on', () => {
    const { save, poi } = setup()
    const j = recordArrival([], poi, { id: 'a', creditedMs: 1 })
    expect(recordArrival(j, poi, { id: 'b', creditedMs: 1 })).toBe(j)
    const other = setup().region.pois.find((p) => p.id !== poi.id)!
    const again = travel({ ...save, destination: other.id, journal: j, lastSessionId: 'z' }, session('a', 500)).save
    expect(again.journal).toBe(j)
  })

  it('lists newest first', () => {
    const { region } = setup()
    const [a, b] = region.pois
    const j = recordArrival(recordArrival([], a, { id: '1', creditedMs: 1, endedAt: 10 }), b, { id: '2', creditedMs: 1, endedAt: 20 })
    expect(newestFirst(j).map((e) => e.poiId)).toEqual([b.id, a.id])
  })

  it('rejects a save with a malformed journal', () => {
    expect(isSave({ ...newSave(1), journal: [{ nope: 1 }] })).toBe(false)
    expect(isSave({ ...newSave(1), journal: 'x' })).toBe(false)
  })
})
