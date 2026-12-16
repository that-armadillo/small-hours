import { describe, expect, it } from 'vitest'
import { DAY_MS } from './atmosphere'
import { celestialArc, skyStopsAt } from './pixiScene'

describe('time-of-day sky and celestial arc', () => {
  it('produces distinct sky palettes for night, dawn, day, and dusk', () => {
    const night = skyStopsAt(0)
    const dawn = skyStopsAt(DAY_MS * 0.25)
    const day = skyStopsAt(DAY_MS * 0.5)
    const dusk = skyStopsAt(DAY_MS * 0.75)
    expect(night).not.toEqual(dawn)
    expect(dawn).not.toEqual(day)
    expect(day).not.toEqual(dusk)
    expect(dusk).not.toEqual(night)
    expect(dawn).not.toEqual(dusk)
  })

  it('places sun and moon opposite each other across the day cycle', () => {
    const noon = celestialArc(DAY_MS * 0.5, 400)
    expect(noon.sunVis).toBeCloseTo(1, 3)
    expect(noon.moonVis).toBe(0)
    expect(noon.sunY).toBeLessThan(noon.moonY)

    const midnight = celestialArc(0, 400)
    expect(midnight.moonVis).toBeCloseTo(1, 3)
    expect(midnight.sunVis).toBe(0)
    expect(midnight.moonY).toBeLessThan(midnight.sunY)
  })
})
