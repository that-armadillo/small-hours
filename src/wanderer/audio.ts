import { daylight } from './atmosphere'
import { Biome } from './generate'
import type { Mode } from './pixiScene'

// Synthesized sound for the journey scene: no asset files. Pure presentation: it only reads what the
// scene is showing and never touches sessions, saves or time accounting. Everything is best-effort,
// so a missing or blocked WebAudio just means silence.

export interface SoundState {
  on: boolean
  biome: Biome
  mode: Mode
}
export interface Soundscape {
  update(s: SoundState): void
  /** A short chime for reaching a place. */
  arrive(): void
  destroy(): void
}

/** Wind colour and loudness per biome: lowpass cutoff (Hz) and gain. */
export const AMBIENCE: Record<number, { freq: number; gain: number }> = {
  [Biome.Grass]: { freq: 500, gain: 0.05 },
  [Biome.Forest]: { freq: 320, gain: 0.06 },
  [Biome.Hills]: { freq: 850, gain: 0.06 },
}
/** Seconds between footfalls. */
export const STEP_EVERY = { walk: 0.42, stroll: 0.8 } as const

// Browsers only let audio start after a user gesture, so the context is created on demand once one has happened.
let ctx: AudioContext | undefined
let gestured = false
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
    if (ctx?.state === 'suspended') void ctx.resume().catch(() => {})
  }
  for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, onGesture, { passive: true })
}

function noiseBuffer(c: AudioContext, seconds: number) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buf
}

export function createSoundscape(): Soundscape {
  let rig: ReturnType<typeof build> | undefined
  let state: SoundState | undefined
  let steps: ReturnType<typeof setInterval> | undefined

  function build(c: AudioContext) {
    const noise = noiseBuffer(c, 2)
    const master = c.createGain()
    master.gain.value = 0
    master.connect(c.destination)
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
    wind.connect(lowpass).connect(swell).connect(master)
    wind.start()
    lfo.start()
    return { c, noise, master, lowpass, swell, depth, wind, lfo }
  }

  const footstep = () => {
    if (!rig) return
    const { c, noise, master } = rig
    const src = c.createBufferSource()
    src.buffer = noise
    const band = c.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 220 + Math.random() * 80
    const env = c.createGain()
    const t = c.currentTime
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(0.18, t + 0.01)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
    src.connect(band).connect(env).connect(master)
    src.start(t, Math.random(), 0.12)
  }

  const apply = () => {
    if (!rig || !state) return
    const { c, master, lowpass, swell, depth } = rig
    const t = c.currentTime
    const a = AMBIENCE[state.biome] ?? AMBIENCE[Biome.Grass]
    const night = 1 - daylight(Date.now())
    master.gain.setTargetAtTime(state.on ? 1 : 0, t, 0.6)
    lowpass.frequency.setTargetAtTime(a.freq * (1 - 0.35 * night), t, 1.5) // wind is duller at night
    swell.gain.setTargetAtTime(a.gain, t, 1.5)
    depth.gain.setTargetAtTime(a.gain * 0.5, t, 1.5)
    const every = state.mode === 'rest' ? 0 : STEP_EVERY[state.mode]
    clearInterval(steps)
    steps = state.on && every ? setInterval(footstep, every * 1000) : undefined
  }

  return {
    update(s) {
      try {
        state = s
        if (!rig) {
          const c = s.on ? context() : undefined
          if (!c) {
            // No gesture yet (e.g. after a reload): try again on the next one.
            if (s.on && typeof window !== 'undefined') window.addEventListener('pointerdown', () => state && this.update(state), { once: true })
            return
          }
          rig = build(c)
        }
        if (s.on) context() // resumes a suspended context
        apply()
      } catch {
        // WebAudio unavailable or refused: stay silent.
      }
    },
    arrive() {
      try {
        if (!rig || !state?.on) return
        const { c, master } = rig
        const t = c.currentTime
        for (const [i, hz] of [523.25, 783.99].entries()) {
          const osc = c.createOscillator()
          const env = c.createGain()
          osc.frequency.value = hz
          env.gain.setValueAtTime(0.0001, t + i * 0.18)
          env.gain.exponentialRampToValueAtTime(0.12, t + i * 0.18 + 0.03)
          env.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 1.4)
          osc.connect(env).connect(master)
          osc.start(t + i * 0.18)
          osc.stop(t + i * 0.18 + 1.5)
        }
      } catch {
        // Silent on failure.
      }
    },
    destroy() {
      clearInterval(steps)
      try {
        rig?.wind.stop()
        rig?.lfo.stop()
        rig?.master.disconnect()
      } catch {
        // Already stopped.
      }
      rig = undefined
    },
  }
}
