// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FAST_DAY_MS, skyAt } from '../sky'
import { weatherAt } from './atmosphere'
import { Biome } from './generate'

/** Any audio node, param or method: calling it or reading from it gives another one, so every sound can be wired up. */
const node = (): unknown =>
  new Proxy(() => {}, { get: (_, k) => (k === 'connect' ? (to: unknown) => to : node()), set: () => true, apply: () => node() })

let made: FakeContext[] = []
class FakeContext {
  state = 'running'
  currentTime = 0
  sampleRate = 10
  destination = node()
  constructor() { made.push(this) }
  createBuffer = () => ({ getChannelData: () => new Float32Array(20) })
  createGain = node.bind(null)
  createOscillator = vi.fn(node)
  createBufferSource = node.bind(null)
  createBiquadFilter = node.bind(null)
  suspend = async () => { this.state = 'suspended' }
  resume = async () => { this.state = 'running' }
}

beforeEach(() => {
  made = []
  vi.useFakeTimers()
  // Wildlife depends on the clock and on chance: pin both to a clear noon where a bird sings every second.
  let noon = FAST_DAY_MS / 2
  while (weatherAt(noon) !== 'clear' || weatherAt(noon + 30_000) !== 'clear') noon += FAST_DAY_MS
  vi.setSystemTime(noon)
  expect(skyAt(noon, 'fast').light).toBe(1)
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.resetModules()
  vi.stubGlobal('AudioContext', FakeContext)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('suspends audio when muted or finished, and wakes it when sound comes back', async () => {
  const { createSoundscape } = await import('./audio')
  window.dispatchEvent(new Event('pointerdown'))
  const s = createSoundscape()
  const at = (master: number) => s.update({ volume: { master, ambience: 1, footsteps: 1 }, biome: Biome.Grass, mode: 'rest', sky: 'fast' })
  at(1)
  expect(made).toHaveLength(1)
  const before = made[0].createOscillator.mock.calls.length
  vi.advanceTimersByTime(10_000)
  expect(made[0].createOscillator.mock.calls.length).toBeGreaterThan(before) // birds really sang
  expect(made[0].state).toBe('running')
  at(0)
  vi.advanceTimersByTime(5000)
  expect(made[0].state).toBe('suspended')
  window.dispatchEvent(new Event('pointerdown')) // a click elsewhere must not wake a muted scene
  expect(made[0].state).toBe('suspended')
  at(1)
  expect(made[0].state).toBe('running')
  s.destroy()
  vi.advanceTimersByTime(4000)
  expect(made[0].state).toBe('suspended')
})
