import { ZONES } from './zones'

// The sky over camp and over every walk. Pure and wall-clock, never credited time: it can't pause, reward or punish.
// 'real' follows the actual sun and moon where the device's time zone is; 'fast' packs a whole day into 20 minutes.
export type SkyMode = 'real' | 'fast'

export type Stage = 'dawn' | 'day' | 'dusk' | 'lastLight' | 'night' | 'smallHours' | 'paling'

/** Where the sun or moon is drawn: `x` 0–1 across the view, `up` its height, 1 at its highest and below 0 once set. */
export interface Body {
  x: number
  up: number
}

export interface Sky {
  stage: Stage
  /** 0 = night, 1 = day, easing through dawn and dusk; 0.5 as the sun touches the horizon. */
  light: number
  /** How much dawn or dusk colour there is, strongest at sunrise and sunset. `rising` says which of the two. */
  glow: number
  rising: boolean
  stars: number
  /** 1 once the small hours are well under way: a lower fire and the most stars. */
  deep: number
  sun: Body
  moon: Body
  /** Share of the moon's face that is lit, and on which side. */
  lit: number
  litRight: boolean
  /** How much the moon brightens the land. */
  moonlight: number
}

export interface Place {
  lat: number
  lon: number
}

export const FAST_DAY_MS = 20 * 60_000
/** The fast sky's moon takes this many of its nights to go from new to new. */
const FAST_MOON_NIGHTS = 8

const RAD = Math.PI / 180
const ramp = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)))

/**
 * Roughly where the device is, from its time zone's city. No permission, no network, and close enough for a sunset.
 * A zone without a city (UTC, say) falls back to its offset, which gives the longitude.
 */
export function placeOf(zone: string, offsetMin: number): Place {
  const row = ZONES.split('\n').find((r) => r.split(' ').includes(zone))
  if (!row) return { lat: 45, lon: -offsetMin / 4 }
  const [lat, lon] = row.split(' ')
  return { lat: Number(lat), lon: Number(lon) }
}

const here = (now: number) => placeOf(new Intl.DateTimeFormat().resolvedOptions().timeZone, new Date(now).getTimezoneOffset())

// Low-precision positions (Astronomical Almanac / Meeus): the sun within a minute or two, the moon within about half a degree.
const TILT = 23.4397 * RAD
const equatorial = (lon: number, lat: number) => ({
  ra: Math.atan2(Math.sin(lon) * Math.cos(TILT) - Math.tan(lat) * Math.sin(TILT), Math.cos(lon)),
  dec: Math.asin(Math.sin(lat) * Math.cos(TILT) + Math.cos(lat) * Math.sin(TILT) * Math.sin(lon)),
})

function realBodies(now: number, { lat, lon }: Place) {
  const d = now / 86_400_000 - 10957.5 // days since J2000
  const sunM = (357.5291 + 0.98560028 * d) * RAD
  const sunLon = sunM + (1.9148 * Math.sin(sunM) + 0.02 * Math.sin(2 * sunM) + 282.9372) * RAD
  const moonLon = (218.316 + 13.176396 * d + 6.289 * Math.sin((134.963 + 13.064993 * d) * RAD)) * RAD
  const moonLat = 5.128 * Math.sin((93.272 + 13.22935 * d) * RAD) * RAD
  const seen = (ra: number, dec: number) => {
    const turn = (280.16 + 360.9856235 * d + lon) * RAD - ra
    const hour = Math.atan2(Math.sin(turn), Math.cos(turn)) // 0 due south (or north), negative before that
    const up = Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(hour)
    return { hour, up }
  }
  const sunAt = equatorial(sunLon, 0)
  const moonAt = equatorial(moonLon, moonLat)
  return { sun: seen(sunAt.ra, sunAt.dec), moon: seen(moonAt.ra, moonAt.dec), age: moonLon - sunLon }
}

/** The sky at a moment. `elevation` is the sun's, in degrees; everything else about the light follows from it. */
function describe(elevation: number, rising: boolean, deep: number, sun: Body, moon: Body, age: number, south: boolean): Sky {
  const light = ramp(elevation, -6, 6)
  const lit = (1 - Math.cos(age)) / 2
  return {
    stage:
      elevation >= 6 ? 'day'
        : elevation >= -6 ? (rising ? 'dawn' : 'dusk')
        : elevation >= -12 ? (rising ? 'paling' : 'lastLight')
        : rising ? 'smallHours' : 'night',
    light,
    glow: elevation < 0 ? ramp(elevation, -12, 0) : 1 - ramp(elevation, 0, 6),
    rising,
    stars: ramp(-elevation, 2, 12) * (0.75 + 0.25 * deep),
    deep,
    sun,
    moon,
    lit,
    litRight: Math.sin(age) > 0 !== south, // seen from the south, the moon is upside down
    moonlight: lit * ramp(moon.up, 0, 0.5) * (1 - light),
  }
}

export function skyAt(now: number, mode: SkyMode, place?: Place): Sky {
  if (mode === 'fast') {
    const days = now / FAST_DAY_MS
    const phase = days - Math.floor(days)
    const angle = (phase - 0.25) * 2 * Math.PI // 0 at sunrise
    const low = 9.6 * Math.sin(angle)
    const elevation = low < -6 ? -6 + (low + 6) * 3.4 : low // carries the short night down into full dark
    const rising = Math.cos(angle) > 0
    const arc = (a: number) => ({ x: 0.5 - 0.36 * Math.cos(a), up: Math.sin(a) })
    // The moon keeps its shape for a whole night, so it is counted from noon to noon.
    const age = ((Math.floor(days - 0.5) % FAST_MOON_NIGHTS) + 0.5) * ((2 * Math.PI) / FAST_MOON_NIGHTS)
    return describe(elevation, rising, rising ? ramp(phase, 0, 0.03) * ramp(-elevation, 9, 13) : 0, arc(angle), arc(angle + Math.PI), age, false)
  }
  const at = place ?? here(now)
  const { sun, moon, age } = realBodies(now, at)
  const south = at.lat < 0
  const body = ({ hour, up }: { hour: number; up: number }): Body => {
    // South of the equator the sun crosses the north, from right to left. The root lifts a low winter sun over the hills.
    const across = 0.36 * (hour / (Math.PI / 2)) * (south ? -1 : 1)
    return { x: Math.min(0.96, Math.max(0.04, 0.5 + across)), up: Math.sign(up) * Math.sqrt(Math.abs(up)) }
  }
  const elevation = Math.asin(sun.up) / RAD
  const sinceMidnight = ((sun.hour + Math.PI) / (2 * Math.PI)) * 24
  const rising = sun.hour < 0
  return describe(elevation, rising, rising ? ramp(sinceMidnight, 0, 1.5) * ramp(-elevation, 9, 13) : 0, body(sun), body(moon), age, south)
}

/** The lit part of the moon's disc, `dy` rows from its middle: from and to, across, in the same units as `radius`. Empty when to ≤ from. */
export function moonRow(dy: number, radius: number, { lit, litRight }: Pick<Sky, 'lit' | 'litRight'>): [from: number, to: number] {
  const half = Math.sqrt(Math.max(0, radius * radius - dy * dy))
  const edge = half * (1 - 2 * lit) // where light meets dark, for a moon lit from the right
  return litRight ? [edge, half] : [-half, -edge]
}
