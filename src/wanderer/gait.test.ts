import { describe, expect, it } from 'vitest'
import { PX, STEP, STEP_PX, WALK_FRAMES, advance, footAt, newGait, stoppingDistance, walkFrame } from './gait'
import { FRAMES } from './sprite'

const DT = 1 / 30
const walk = (seconds: number, speed = 30) => {
  const g = newGait()
  let landed = 0
  for (let i = 0; i < seconds * 30; i++) landed += advance(g, speed, DT)
  return { g, landed }
}

describe('gait', () => {
  it('keeps a planted foot still on the ground, and always has one planted', () => {
    for (let f = 0; f < WALK_FRAMES; f++) {
      const feet = [footAt(f), footAt(f + STEP_PX)]
      expect(feet.some((p) => p.lift === 0)).toBe(true)
      if (f < STEP_PX - 1) expect(footAt(f + 1).x - footAt(f).x).toBe(-1) // one pixel back per pixel of ground
    }
    expect(walkFrame(PX * 3)).toBe(3)
  })

  it('never jumps a foot by more than a couple of pixels between frames', () => {
    for (let f = 0; f < WALK_FRAMES; f++) expect(Math.abs(footAt(f + 1).x - footAt(f).x)).toBeLessThanOrEqual(2)
  })

  it('stops with the feet together, without speeding up or going back', () => {
    for (const seconds of [0.2, 1, 2.03, 3.11, 4.57]) {
      const { g } = walk(seconds)
      const goal = g.offset + stoppingDistance(g)
      let last = g.speed
      let ticks = 0
      while (g.speed > 0 && ticks++ < 100) {
        const from = g.offset
        advance(g, 0, DT)
        expect(g.offset).toBeGreaterThanOrEqual(from)
        expect(g.speed).toBeLessThanOrEqual(Math.max(last, 7))
        last = g.speed
      }
      expect(ticks).toBeLessThan(60)
      expect(g.offset).toBeCloseTo(goal, 6)
      expect(g.offset / STEP % 1).toBeCloseTo(0.5, 6)
    }
  })

  it('counts one footfall per step', () => {
    const { g, landed } = walk(10)
    expect(landed).toBe(Math.floor(g.offset / STEP))
  })
})

it('every traveler frame is a clean grid', () => {
  for (const rows of Object.values(FRAMES)) for (const r of rows) expect(r).toHaveLength(16)
  for (let f = 0; f < WALK_FRAMES; f++) expect(FRAMES[`walk${f}`]).toHaveLength(FRAMES.side.length)
})

it('keeps the whole head on in every step', () => {
  const head = (name: string) => FRAMES[name].filter((r) => /[^.]/.test(r)).slice(0, 9)
  for (let f = 0; f < WALK_FRAMES; f++) expect(head(`walk${f}`)).toEqual(head('side'))
})
