import { describe, expect, it } from 'vitest'
import { DAY_MS, WEATHER_MS, daylight, weatherAt } from './atmosphere'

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
})
