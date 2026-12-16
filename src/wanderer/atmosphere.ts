import { Biome, mulberry32 } from './generate'

// Simulated sky, kept separate from credited travel time: it follows the wall clock, so it never
// pauses, rewards or punishes anything, and a reload doesn't jump the time of day.
export const DAY_MS = 20 * 60_000
export const WEATHER_MS = 7 * 60_000
export const CAMP_AFTER_MS = 60_000

export type Weather = 'clear' | 'cloudy' | 'mist' | 'rain' | 'snow' | 'storm'

/** Relative odds of each weather per biome. Rain is common in the forest, rare and snowy on the hills. */
export const WEATHER_ODDS: Record<number, Record<Weather, number>> = {
  [Biome.Grass]: { clear: 38, cloudy: 20, mist: 12, rain: 20, snow: 0, storm: 5 },
  [Biome.Forest]: { clear: 28, cloudy: 20, mist: 16, rain: 28, snow: 0, storm: 8 },
  [Biome.Hills]: { clear: 32, cloudy: 22, mist: 14, rain: 8, snow: 18, storm: 6 },
}
const ORDER: Weather[] = ['clear', 'cloudy', 'mist', 'rain', 'snow', 'storm']

/**
 * Deterministic: the same stretch of wall-clock time always rolls the same number, and the biome only
 * decides where that number lands, so walking from meadow to forest shifts the weather gently
 * (clear becomes cloudy, say) instead of rerolling it.
 */
export const weatherAt = (now: number, biome: number = Biome.Grass): Weather => {
  const odds = WEATHER_ODDS[biome] ?? WEATHER_ODDS[Biome.Grass]
  const total = ORDER.reduce((n, w) => n + odds[w], 0)
  let roll = mulberry32(Math.floor(now / WEATHER_MS))() * total
  for (const w of ORDER) if ((roll -= odds[w]) < 0) return w
  return 'clear'
}

export const STRIKE_MS = 14_000

/** When lightning strikes within the 14 s window containing `now`, if it does. Shared by the sky flash and the thunder. */
export const strikeAt = (now: number): number | undefined => {
  const slot = Math.floor(now / STRIKE_MS)
  const rnd = mulberry32(slot * 31 + 7)
  return rnd() < 0.7 ? slot * STRIKE_MS + rnd() * STRIKE_MS : undefined
}

/** 0 = night, 1 = day, easing through dawn and dusk. The cycle starts at midnight. */
export const daylight = (now: number) => {
  const p = (now % DAY_MS) / DAY_MS
  return Math.min(1, Math.max(0, 0.5 - 0.8 * Math.cos(p * Math.PI * 2)))
}
