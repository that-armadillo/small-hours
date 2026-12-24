import { describe, expect, it } from 'vitest'
import { FAST_DAY_MS, type Place, moonRow, placeOf, skyAt } from './sky'

const AMSTERDAM: Place = { lat: 52.4, lon: 4.9 }
const at = (iso: string, place = AMSTERDAM) => skyAt(Date.parse(iso), 'real', place)

/** The minute (UTC) at which the sun crosses the horizon, stepping from `from`. */
const crossing = (from: string, place: Place) => {
  let t = Date.parse(from)
  const start = skyAt(t, 'real', place).sun.up > 0
  while (skyAt(t, 'real', place).sun.up > 0 === start) t += 60_000
  return t
}
const minutesApart = (a: number, iso: string) => Math.abs(a - Date.parse(iso)) / 60_000

describe('the real sun', () => {
  // Published times are for the sun's upper edge with refraction, a few minutes outside the geometric ones used here.
  it('rises and sets within about ten minutes of the almanac', () => {
    expect(minutesApart(crossing('2024-06-21T00:00Z', AMSTERDAM), '2024-06-21T03:18Z')).toBeLessThan(10)
    expect(minutesApart(crossing('2024-06-21T12:00Z', AMSTERDAM), '2024-06-21T20:06Z')).toBeLessThan(10)
    expect(minutesApart(crossing('2024-12-21T00:00Z', AMSTERDAM), '2024-12-21T07:48Z')).toBeLessThan(10)
    expect(minutesApart(crossing('2024-12-21T12:00Z', AMSTERDAM), '2024-12-21T15:29Z')).toBeLessThan(10)
    const sydney = { lat: -33.9, lon: 151.2 }
    expect(minutesApart(crossing('2024-12-20T12:00Z', sydney), '2024-12-20T18:41Z')).toBeLessThan(10)
  })

  it('goes through the stages of a winter day and night in order', () => {
    const stages = ['09:00', '12:00', '15:30', '16:35', '20:00', '02:00', '06:50'].map((h) => at(`2024-12-21T${h}Z`).stage)
    expect(stages).toEqual(['day', 'day', 'dusk', 'lastLight', 'night', 'smallHours', 'paling'])
  })

  it('never gets properly dark on a midsummer night in the north', () => {
    const stages = new Set(Array.from({ length: 48 }, (_, i) => skyAt(Date.parse('2024-06-21T00:00Z') + i * 1_800_000, 'real', { lat: 59.9, lon: 10.8 }).stage))
    expect(stages.has('night')).toBe(false)
    expect(stages.has('smallHours')).toBe(false)
  })

  it('moves left to right in the north and right to left in the south', () => {
    expect(at('2024-06-21T08:00Z').sun.x).toBeLessThan(at('2024-06-21T16:00Z').sun.x)
    const south = { lat: -52.4, lon: 4.9 }
    expect(at('2024-12-21T08:00Z', south).sun.x).toBeGreaterThan(at('2024-12-21T16:00Z', south).sun.x)
  })
})

describe('the real moon', () => {
  it('is new, half and full when the almanac says so', () => {
    expect(at('2024-01-11T11:57Z').lit).toBeLessThan(0.01)
    expect(at('2024-01-18T03:53Z').lit).toBeCloseTo(0.5, 1)
    expect(at('2024-01-25T17:54Z').lit).toBeGreaterThan(0.99)
  })

  it('is lit on the right while it grows, and the other way round in the south', () => {
    expect(at('2024-01-18T03:53Z').litRight).toBe(true)
    expect(at('2024-02-02T23:18Z').litRight).toBe(false)
    expect(at('2024-01-18T03:53Z', { lat: -33.9, lon: 151.2 }).litRight).toBe(false)
  })

  it('lights the land when full and high, not when new', () => {
    expect(at('2024-01-25T23:30Z').moonlight).toBeGreaterThan(0.9)
    expect(at('2024-01-11T23:30Z').moonlight).toBe(0)
  })
})

describe('the fast sky', () => {
  it('is dark at its midnight, bright at its noon, and opposite in sun and moon', () => {
    const midnight = skyAt(0, 'fast')
    const noon = skyAt(FAST_DAY_MS / 2, 'fast')
    expect(midnight).toMatchObject({ light: 0, stars: 1 - 0.25 * (1 - midnight.deep) })
    expect(noon).toMatchObject({ light: 1, stage: 'day', stars: 0 })
    expect(noon.sun.up).toBeCloseTo(1, 5)
    expect(noon.moon.up).toBeCloseTo(-1, 5)
    expect(midnight.moon.up).toBeCloseTo(1, 5)
  })

  it('passes through every stage in one day, and shows more than one moon', () => {
    const stages = new Set(Array.from({ length: 200 }, (_, i) => skyAt((i * FAST_DAY_MS) / 200, 'fast').stage))
    expect(stages.size).toBe(7)
    const moons = new Set(Array.from({ length: 8 }, (_, i) => skyAt(i * FAST_DAY_MS, 'fast').lit.toFixed(2)))
    expect(moons.size).toBeGreaterThan(3)
  })
})

it('keeps every value in range and without a jump, in both skies', () => {
  for (const mode of ['real', 'fast'] as const) {
    const step = mode === 'real' ? 60_000 : 1000
    let last = skyAt(1_700_000_000_000, mode, AMSTERDAM)
    for (let i = 1; i < 1440; i++) {
      const s = skyAt(1_700_000_000_000 + i * step, mode, AMSTERDAM)
      for (const k of ['light', 'glow', 'stars', 'deep', 'lit', 'moonlight'] as const) {
        expect(s[k]).toBeGreaterThanOrEqual(0)
        expect(s[k]).toBeLessThanOrEqual(1)
        if (k !== 'lit') expect(Math.abs(s[k] - last[k])).toBeLessThan(0.1)
      }
      last = s
    }
  }
})

describe('where the device is', () => {
  it('comes from the time zone, by its old name too', () => {
    expect(placeOf('Europe/Amsterdam', -60)).toEqual(AMSTERDAM)
    expect(placeOf('Asia/Calcutta', -330)).toEqual({ lat: 22.5, lon: 88.4 })
  })

  it('falls back to the offset for a zone without a city', () => {
    expect(placeOf('Etc/GMT+5', 300)).toEqual({ lat: 45, lon: -75 })
  })

  it('knows every zone this runtime can report', () => {
    const unknown = Intl.supportedValuesOf('timeZone').filter((z) => placeOf(z, 9999).lon === -9999 / 4)
    expect(unknown.filter((z) => z !== 'UTC')).toEqual([])
  })
})

it('draws a thin moon thin and a full moon whole', () => {
  expect(moonRow(0, 10, { lit: 1, litRight: true })).toEqual([-10, 10])
  const [from, to] = moonRow(0, 10, { lit: 0.1, litRight: false })
  expect([from, to]).toEqual([-10, -8])
})
