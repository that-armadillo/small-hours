import { mulberry32 } from './generate'

// Simulated sky, kept separate from credited travel time: it follows the wall clock, so it never
// pauses, rewards or punishes anything, and a reload doesn't jump the time of day.
export const DAY_MS = 20 * 60_000
export const WEATHER_MS = 7 * 60_000

export type Weather = 'clear' | 'cloudy' | 'rain' | 'mist'
const WEATHERS: Weather[] = ['clear', 'clear', 'cloudy', 'rain', 'mist']

/** Deterministic: the same stretch of wall-clock time always has the same weather. */
export const weatherAt = (now: number): Weather =>
  WEATHERS[Math.floor(mulberry32(Math.floor(now / WEATHER_MS))() * WEATHERS.length)]

/** 0 = night, 1 = day, easing through dawn and dusk. The cycle starts at midnight. */
export const daylight = (now: number) => {
  const p = (now % DAY_MS) / DAY_MS
  return Math.min(1, Math.max(0, 0.5 - 0.8 * Math.cos(p * Math.PI * 2)))
}
