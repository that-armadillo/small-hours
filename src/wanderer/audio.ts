import { type SkyMode, skyAt } from '../sky'
import { type Weather, STRIKE_MS, strikeAt, weatherAt } from './atmosphere'
import { Biome } from './generate'
import type { Volume } from '../prefs'
import type { Mode } from './pixiScene'

// Synthesized sound for the journey scene: no asset files. Pure presentation: it only reads what the
// scene is showing and never touches sessions, saves or time accounting. Everything is best-effort,
// so a missing or blocked WebAudio just means silence.

export interface SoundState {
  /** Levels from prefs; a master of 0 is silence. */
  volume: Volume
  biome: Biome
  mode: Mode
  sky: SkyMode
  /** Open water close by: adds a creek. */
  nearWater?: boolean
  /** Traveler has settled into camp after resting 60 s: fades in campfire crackle. */
  camping?: boolean
}
export interface Soundscape {
  update(s: SoundState): void
  /** A foot has just landed in the scene. */
  step(): void
  /** A short chime for reaching a place. */
  arrive(): void
  /** One soft, low bell when the session's planned time is up. */
  bell(): void
  destroy(): void
}

/** Wind colour and loudness per biome: lowpass cutoff (Hz) and gain. */
export const AMBIENCE: Record<number, { freq: number; gain: number }> = {
  [Biome.Grass]: { freq: 500, gain: 0.05 },
  [Biome.Forest]: { freq: 320, gain: 0.06 },
  [Biome.Hills]: { freq: 850, gain: 0.06 },
}
const WEATHER_WIND: Record<Weather, number> = { clear: 1, cloudy: 1, mist: 0.7, rain: 1.2, snow: 0.8, storm: 2 }
/** How much each weather lets birds (and, at night, crickets) carry on. */
const WEATHER_LIFE: Record<Weather, number> = { clear: 1, cloudy: 0.6, mist: 0.4, rain: 0, snow: 0, storm: 0 }
const RAIN_GAIN: Partial<Record<Weather, number>> = { rain: 0.07, storm: 0.12 }
/** Birdsong per second at full daylight in clear weather, and how loud crickets get at full night. */
const BIRDS: Record<number, number> = { [Biome.Grass]: 0.25, [Biome.Forest]: 0.7, [Biome.Hills]: 0.06 }
const CRICKETS: Record<number, number> = { [Biome.Grass]: 1, [Biome.Forest]: 0.7, [Biome.Hills]: 0 }

export interface Mix {
  windFreq: number
  wind: number
  rain: number
  water: number
  fire: number
  /** Expected chirp phrases per second. */
  birds: number
  crickets: number
}

/** What should be audible: pure, so each place and sky can be checked without a sound card. */
export function mixFor(biome: Biome, nearWater: boolean, weather: Weather, light: number, camping = false): Mix {
  const a = AMBIENCE[biome] ?? AMBIENCE[Biome.Grass]
  const night = 1 - light
  const life = WEATHER_LIFE[weather]
  return {
    windFreq: a.freq * (1 - 0.35 * night), // wind is duller at night
    wind: a.gain * WEATHER_WIND[weather],
    rain: RAIN_GAIN[weather] ?? 0,
    water: nearWater ? 0.05 : 0,
    fire: camping ? 0.045 : 0,
    birds: (BIRDS[biome] ?? 0) * light * light * life,
    crickets: 0.014 * (CRICKETS[biome] ?? 0) * Math.max(0, night - 0.5) * 2 * life,
  }
}

export interface FootstepProfile {
  filterType: BiquadFilterType
  freqMin: number
  freqRange: number
  q: number
  gain: number
  attack: number
  decay: number
  crisp?: { freq: number; q: number; gain: number; decay: number }
}

/** Footstep filter and envelope per biome and weather: dampened in rain/storm, crisp twigs/gravel in Forest/Hills. */
export function footstepProfile(biome: Biome, weather: Weather): FootstepProfile {
  const base: FootstepProfile =
    biome === Biome.Forest
      ? { filterType: 'bandpass', freqMin: 240, freqRange: 80, q: 1.0, gain: 0.15, attack: 0.01, decay: 0.085, crisp: { freq: 1800, q: 2.2, gain: 0.08, decay: 0.035 } }
      : biome === Biome.Hills
        ? { filterType: 'bandpass', freqMin: 650, freqRange: 300, q: 1.4, gain: 0.17, attack: 0.008, decay: 0.075, crisp: { freq: 2400, q: 1.6, gain: 0.09, decay: 0.045 } }
        : { filterType: 'bandpass', freqMin: 320, freqRange: 120, q: 0.7, gain: 0.14, attack: 0.015, decay: 0.11 }
  if (weather === 'rain' || weather === 'storm') {
    return {
      filterType: base.filterType,
      freqMin: base.freqMin * 0.65,
      freqRange: base.freqRange * 0.65,
      q: base.q,
      gain: base.gain * 0.72,
      attack: base.attack,
      decay: base.decay * 1.15,
    }
  }
  return base
}

const audible = (s: SoundState) => s.volume.master > 0

/** Seconds between footfalls, matching the scene's pace. Only used while the scene isn't reporting its own steps. */
export const STEP_EVERY = { walk: 0.4, stroll: 0.8 } as const

// Browsers only let audio start after a user gesture, so the context is created on demand once one has happened.
let ctx: AudioContext | undefined
let gestured = false
/** Whether a soundscape is meant to be heard right now. */
let sounding = false
let sleeper: ReturnType<typeof setTimeout> | undefined
/** Suspends the context once what is ringing has faded: a silent graph still costs battery while it runs. */
function sleepAfter(ms: number) {
  clearTimeout(sleeper)
  sleeper = setTimeout(() => {
    if (!sounding && ctx?.state === 'running') void ctx.suspend().catch(() => {})
  }, ms)
}
function context(): AudioContext | undefined {
  if (!gestured) return undefined
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return undefined
    ctx ??= new Ctor()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    return ctx
  } catch {
    return undefined
  }
}
if (typeof window !== 'undefined') {
  const onGesture = () => {
    gestured = true
    if (sounding && ctx?.state === 'suspended') void ctx.resume().catch(() => {})
  }
  for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, onGesture, { passive: true })
}

function noiseBuffer(c: AudioContext, seconds: number) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buf
}

/**
 * The arrival chime on its own, straight to the speakers, so an opted-in alert plays even with the scene's sound off.
 * Best-effort like everything here: no gesture yet or no WebAudio means silence.
 */
export function chime(level: number) {
  try {
    const c = context()
    if (!c || level <= 0) return
    const out = c.createGain()
    out.gain.value = level
    out.connect(c.destination)
    playChime(c, out)
    setTimeout(() => out.disconnect(), 2500)
    sleepAfter(3000)
  } catch {
    // Silent on failure.
  }
}

/** Two soft rising notes, a fifth apart. */
function playChime(c: AudioContext, out: AudioNode) {
  const t = c.currentTime
  for (const [i, hz] of [523.25, 783.99].entries()) {
    const osc = c.createOscillator()
    const env = c.createGain()
    osc.frequency.value = hz
    env.gain.setValueAtTime(0.0001, t + i * 0.18)
    env.gain.exponentialRampToValueAtTime(0.12, t + i * 0.18 + 0.03)
    env.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 1.4)
    osc.connect(env).connect(out)
    osc.start(t + i * 0.18)
    osc.stop(t + i * 0.18 + 1.5)
  }
}

export function createSoundscape(): Soundscape {
  let rig: ReturnType<typeof build> | undefined
  let state: SoundState | undefined
  let steps: ReturnType<typeof setInterval> | undefined
  let lastStep = -Infinity
  let tick: ReturnType<typeof setInterval> | undefined
  // Once destroyed, nothing may rebuild the rig (a late gesture retry would otherwise play on after the scene is gone).
  let dead = false
  let retry: (() => void) | undefined

  function build(c: AudioContext) {
    const noise = noiseBuffer(c, 2)
    const master = c.createGain()
    master.gain.value = 0
    master.connect(c.destination)
    // Ambience (wind, rain, creek, wildlife, thunder) and footsteps each have their own level under the master.
    const amb = c.createGain()
    amb.connect(master)
    const stepBus = c.createGain()
    stepBus.connect(master)
    const wind = c.createBufferSource()
    wind.buffer = noise
    wind.loop = true
    const lowpass = c.createBiquadFilter()
    lowpass.type = 'lowpass'
    const swell = c.createGain()
    swell.gain.value = 0
    // A slow oscillator makes the wind rise and fall.
    const lfo = c.createOscillator()
    lfo.frequency.value = 0.12
    const depth = c.createGain()
    lfo.connect(depth).connect(swell.gain)
    wind.connect(lowpass).connect(swell).connect(amb)
    wind.start()
    lfo.start()

    // Rain: hiss from filtered noise.
    const rainSrc = c.createBufferSource()
    rainSrc.buffer = noise
    rainSrc.loop = true
    const rainBand = c.createBiquadFilter()
    rainBand.type = 'bandpass'
    rainBand.frequency.value = 3200
    rainBand.Q.value = 0.4
    const rainGain = c.createGain()
    rainGain.gain.value = 0
    rainSrc.connect(rainBand).connect(rainGain).connect(amb)
    rainSrc.start(0, 0.5)

    // Creek: mid-band noise whose level burbles at two unrelated rates.
    const creekSrc = c.createBufferSource()
    creekSrc.buffer = noise
    creekSrc.loop = true
    const creekBand = c.createBiquadFilter()
    creekBand.type = 'bandpass'
    creekBand.frequency.value = 1100
    creekBand.Q.value = 1.2
    const creekBurble = c.createGain()
    creekBurble.gain.value = 0.6
    const creekGain = c.createGain()
    creekGain.gain.value = 0
    const creekLfos: OscillatorNode[] = []
    for (const [hz, amt] of [[3.1, 0.25], [5.7, 0.15]]) {
      const o = c.createOscillator()
      const g = c.createGain()
      o.frequency.value = hz
      g.gain.value = amt
      o.connect(g).connect(creekBurble.gain)
      o.start()
      creekLfos.push(o)
    }
    creekSrc.connect(creekBand).connect(creekBurble).connect(creekGain).connect(amb)
    creekSrc.start(0, 1)

    // Crickets: a high tone chopped fast.
    const cricket = c.createOscillator()
    cricket.frequency.value = 4300
    const chop = c.createGain()
    chop.gain.value = 0.5
    const chopLfo = c.createOscillator()
    chopLfo.frequency.value = 16
    const chopDepth = c.createGain()
    chopDepth.gain.value = 0.5
    chopLfo.connect(chopDepth).connect(chop.gain)
    const cricketGain = c.createGain()
    cricketGain.gain.value = 0
    cricket.connect(chop).connect(cricketGain).connect(amb)
    cricket.start()
    chopLfo.start()

    // Campfire: warm low ember rumble, modulated gently, under the ambience bus.
    const fireSrc = c.createBufferSource()
    fireSrc.buffer = noise
    fireSrc.loop = true
    const fireLow = c.createBiquadFilter()
    fireLow.type = 'lowpass'
    fireLow.frequency.value = 260
    fireLow.Q.value = 0.7
    const fireFlicker = c.createGain()
    fireFlicker.gain.value = 0.7
    const fireLfo = c.createOscillator()
    fireLfo.frequency.value = 3.7
    const fireDepth = c.createGain()
    fireDepth.gain.value = 0.25
    fireLfo.connect(fireDepth).connect(fireFlicker.gain)
    const fireGain = c.createGain()
    fireGain.gain.value = 0
    fireSrc.connect(fireLow).connect(fireFlicker).connect(fireGain).connect(amb)
    fireSrc.start(0, 0.25)
    fireLfo.start()
    return {
      c, noise, master, amb, stepBus, lowpass, swell, depth, wind, lfo,
      rainSrc, rainGain, creekSrc, creekGain, creekLfos, cricket, chopLfo, cricketGain,
      fireSrc, fireLfo, fireGain,
    }
  }

  const footstep = () => {
    if (!rig || rig.c.state !== 'running') return
    const { c, noise, stepBus } = rig
    const biome = state?.biome ?? Biome.Grass
    const p = footstepProfile(biome, weatherAt(Date.now(), biome))
    const src = c.createBufferSource()
    src.buffer = noise
    const band = c.createBiquadFilter()
    band.type = p.filterType
    band.frequency.value = p.freqMin + Math.random() * p.freqRange
    band.Q.value = p.q
    const env = c.createGain()
    const t = c.currentTime
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(p.gain, t + p.attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t + p.decay)
    src.connect(band).connect(env).connect(stepBus)
    src.start(t, Math.random(), p.decay + 0.03)
    if (p.crisp && Math.random() < 0.75) {
      const crispSrc = c.createBufferSource()
      crispSrc.buffer = noise
      const crispBand = c.createBiquadFilter()
      crispBand.type = 'bandpass'
      crispBand.frequency.value = p.crisp.freq * (0.85 + Math.random() * 0.3)
      crispBand.Q.value = p.crisp.q
      const crispEnv = c.createGain()
      crispEnv.gain.setValueAtTime(0.0001, t)
      crispEnv.gain.exponentialRampToValueAtTime(p.crisp.gain, t + 0.005)
      crispEnv.gain.exponentialRampToValueAtTime(0.0001, t + p.crisp.decay)
      crispSrc.connect(crispBand).connect(crispEnv).connect(stepBus)
      crispSrc.start(t, Math.random(), p.crisp.decay + 0.02)
    }
  }

  /** A short phrase of two to four rising or falling notes. Hills birds are lower and slower. */
  const chirp = (low: boolean) => {
    if (!rig || rig.c.state !== 'running') return
    const { c, amb } = rig
    const t0 = c.currentTime
    const base = (low ? 1400 : 2400) + Math.random() * (low ? 400 : 1600)
    const dir = Math.random() < 0.5 ? 1 : -1
    const notes = 2 + Math.floor(Math.random() * 3)
    for (let i = 0; i < notes; i++) {
      const t = t0 + i * (low ? 0.28 : 0.11)
      const osc = c.createOscillator()
      const env = c.createGain()
      osc.frequency.setValueAtTime(base * (1 + dir * 0.08 * i), t)
      osc.frequency.exponentialRampToValueAtTime(base * (1 + dir * 0.08 * i + 0.25), t + 0.07)
      env.gain.setValueAtTime(0.0001, t)
      env.gain.exponentialRampToValueAtTime(0.03, t + 0.012)
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
      osc.connect(env).connect(amb)
      osc.start(t)
      osc.stop(t + 0.1)
    }
  }

  /** Low rolling rumble, arriving after the flash like real thunder. */
  const thunder = (delay: number) => {
    if (!rig || rig.c.state !== 'running') return
    const { c, noise, amb } = rig
    const src = c.createBufferSource()
    src.buffer = noise
    src.loop = true
    const low = c.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 180
    const env = c.createGain()
    const t = c.currentTime + delay
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(0.55, t + 0.25)
    env.gain.exponentialRampToValueAtTime(0.18, t + 1.2)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 4.5)
    src.connect(low).connect(env).connect(amb)
    src.start(t, Math.random(), 4.6)
  }

  const crackle = (offset: number) => {
    if (!rig || rig.c.state !== 'running') return
    const { c, noise, amb } = rig
    const src = c.createBufferSource()
    src.buffer = noise
    const band = c.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 2400 + Math.random() * 2200
    band.Q.value = 3.5
    const env = c.createGain()
    const t = c.currentTime + offset
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(0.035, t + 0.004)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.025)
    src.connect(band).connect(env).connect(amb)
    src.start(t, Math.random(), 0.03)
  }

  let lastStrike = Date.now()
  /** Once a second: birds by chance, campfire crackles when camping, and thunder for any strike that has just happened. */
  const nature = () => {
    if (!rig || rig.c.state !== 'running' || !state || !audible(state)) return
    const now = Date.now()
    const weather = weatherAt(now, state.biome)
    const mix = mixFor(state.biome, !!state.nearWater, weather, skyAt(now, state.sky).light, !!state.camping)
    if (Math.random() < mix.birds) chirp(state.biome === Biome.Hills)
    if (mix.fire > 0) {
      const pops = 1 + Math.floor(Math.random() * 3)
      for (let i = 0; i < pops; i++) crackle(Math.random() * 0.9)
    }
    if (weather === 'storm') {
      const hit = [strikeAt(now), strikeAt(now - STRIKE_MS)].find((h) => h !== undefined && h <= now && h > lastStrike && now - h < STRIKE_MS)
      if (hit !== undefined) {
        lastStrike = hit
        thunder(1.2 + Math.random() * 2.5)
      }
    }
  }
  const apply = () => {
    if (!rig || !state) return
    const { c, master, amb, stepBus, lowpass, swell, depth, rainGain, creekGain, cricketGain, fireGain } = rig
    const t = c.currentTime
    const now = Date.now()
    const mix = mixFor(state.biome, !!state.nearWater, weatherAt(now, state.biome), skyAt(now, state.sky).light, !!state.camping)
    master.gain.setTargetAtTime(state.volume.master, t, 0.6)
    amb.gain.setTargetAtTime(state.volume.ambience, t, 0.3)
    stepBus.gain.setTargetAtTime(state.volume.footsteps, t, 0.3)
    lowpass.frequency.setTargetAtTime(mix.windFreq, t, 1.5)
    swell.gain.setTargetAtTime(mix.wind, t, 1.5)
    depth.gain.setTargetAtTime(mix.wind * 0.5, t, 1.5)
    rainGain.gain.setTargetAtTime(mix.rain, t, 2)
    creekGain.gain.setTargetAtTime(mix.water, t, 1.5)
    cricketGain.gain.setTargetAtTime(mix.crickets, t, 2)
    fireGain.gain.setTargetAtTime(mix.fire, t, 2.5)
  }

  const syncSteps = () => {
    clearInterval(steps)
    const every = !state || state.mode === 'rest' || state.mode === 'stand' || !state.volume.footsteps ? 0 : STEP_EVERY[state.mode]
    // The scene calls `step` as each foot lands. In a hidden tab, or with motion reduced, nothing moves there, so keep time here.
    const keepTime = () => performance.now() - lastStep > every * 2000 && footstep()
    steps = state && audible(state) && every ? setInterval(keepTime, every * 1000) : undefined
  }

  return {
    update(s) {
      if (dead) return
      try {
        state = s
        sounding = audible(s)
        if (!rig) {
          const c = audible(s) ? context() : undefined
          if (!c) {
            // No gesture yet (e.g. after a reload): try again on the next one.
            if (audible(s) && !retry && typeof window !== 'undefined') {
              retry = () => {
                if (retry) {
                  window.removeEventListener('pointerdown', retry)
                  window.removeEventListener('keydown', retry)
                }
                retry = undefined
                if (state) this.update(state)
              }
              window.addEventListener('pointerdown', retry)
              window.addEventListener('keydown', retry)
            }
            return
          }
          rig = build(c)
        }
        if (audible(s)) context() // resumes a suspended context
        apply()
        syncSteps()
        // The sky moves with the wall clock, so re-mix now and then even when nothing else changed.
        // Not while suspended, where the clock stands still and scheduled changes would only pile up.
        if (!sounding) {
          clearInterval(tick)
          tick = undefined
          sleepAfter(4000)
        } else if (!tick) {
          tick = setInterval(() => {
            if (rig?.c.state !== 'running') return
            apply()
            nature()
          }, 1000)
        }
      } catch {
        // WebAudio unavailable or refused: stay silent.
      }
    },
    step() {
      lastStep = performance.now()
      try {
        if (state && audible(state) && state.volume.footsteps) footstep()
      } catch {
        // Silent on failure.
      }
    },
    arrive() {
      try {
        if (!rig || !state || !audible(state)) return
        playChime(rig.c, rig.master)
      } catch {
        // Silent on failure.
      }
    },
    bell() {
      try {
        if (!rig || !state || !audible(state)) return
        const { c, master } = rig
        const t = c.currentTime
        // A bell is a fundamental plus a few inharmonic partials that fade faster than it does.
        for (const [ratio, gain, decay] of [[1, 0.1, 3.2], [2.76, 0.035, 1.6], [5.4, 0.015, 0.8]] as const) {
          const osc = c.createOscillator()
          const env = c.createGain()
          osc.frequency.value = 392 * ratio
          env.gain.setValueAtTime(0.0001, t)
          env.gain.exponentialRampToValueAtTime(gain, t + 0.02)
          env.gain.exponentialRampToValueAtTime(0.0001, t + decay)
          osc.connect(env).connect(master)
          osc.start(t)
          osc.stop(t + decay + 0.1)
        }
      } catch {
        // Silent on failure.
      }
    },
    destroy() {
      dead = true
      sounding = false
      sleepAfter(3000) // long enough for an arrival chime to ring out
      if (retry) {
        window.removeEventListener('pointerdown', retry)
        window.removeEventListener('keydown', retry)
      }
      retry = undefined
      clearInterval(steps)
      clearInterval(tick)
      tick = undefined
      try {
        rig?.wind.stop()
        rig?.lfo.stop()
        rig?.rainSrc.stop()
        rig?.creekSrc.stop()
        for (const o of rig?.creekLfos ?? []) o.stop()
        rig?.cricket.stop()
        rig?.chopLfo.stop()
        rig?.fireSrc.stop()
        rig?.fireLfo.stop()
        rig?.master.disconnect()
      } catch {
        // Already stopped.
      }
      rig = undefined
    },
  }
}
