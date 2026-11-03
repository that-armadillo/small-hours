import { describe, expect, it } from 'vitest'
import { Biome } from './generate'
import { DAY_MS, STRIKE_MS, WEATHER_MS, WEATHER_ODDS, daylight, strikeAt, weatherAt } from './atmosphere'

describe('atmosphere', () => {
  it('is dark at midnight, bright at noon, and always within 0..1', () => {
    expect(daylight(0)).toBe(0)
    expect(daylight(DAY_MS / 2)).toBe(1)
    for (let t = 0; t < DAY_MS; t += 10_000) expect(daylight(t)).toBeGreaterThanOrEqual(0)
  })
  it('holds one weather per slot and eventually varies', () => {
    expect(weatherAt(5 * WEATHER_MS + 1)).toBe(weatherAt(5 * WEATHER_MS + WEATHER_MS - 1))
    expect(new Set(Array.from({ length: 40 }, (_, i) => weatherAt(i * WEATHER_MS))).size).toBeGreaterThan(2)
  })

  const share = (biome: Biome, w: string, n = 4000) =>
    Array.from({ length: n }, (_, i) => weatherAt(i * WEATHER_MS, biome)).filter((x) => x === w).length / n

  it('rains more in the forest than on the hills, and snows only on the hills', () => {
    expect(share(Biome.Forest, 'rain')).toBeGreaterThan(share(Biome.Hills, 'rain') * 2)
    expect(share(Biome.Hills, 'snow')).toBeGreaterThan(0.1)
    expect(share(Biome.Forest, 'snow')).toBe(0)
    expect(share(Biome.Grass, 'snow')).toBe(0)
  })
  it('keeps storms rare but possible in every land biome', () => {
    for (const b of [Biome.Grass, Biome.Forest, Biome.Hills]) {
      expect(share(b, 'storm')).toBeGreaterThan(0.02)
      expect(share(b, 'storm')).toBeLessThan(0.12)
    }
  })
  it('has odds for every land biome, so a missing biome never throws', () => {
    for (const b of [Biome.Grass, Biome.Forest, Biome.Hills]) expect(WEATHER_ODDS[b]).toBeDefined()
    expect(weatherAt(0, Biome.Water)).toBeDefined()
  })
  it('puts at most one deterministic strike in each window', () => {
    let strikes = 0
    for (let slot = 0; slot < 200; slot++) {
      const t = strikeAt(slot * STRIKE_MS + 5)
      expect(t).toBe(strikeAt(slot * STRIKE_MS + STRIKE_MS - 5))
      if (t !== undefined) {
        strikes++
        expect(t).toBeGreaterThanOrEqual(slot * STRIKE_MS)
        expect(t).toBeLessThan((slot + 1) * STRIKE_MS)
      }
    }
    expect(strikes).toBeGreaterThan(80)
    expect(strikes).toBeLessThan(200)
  })
})
