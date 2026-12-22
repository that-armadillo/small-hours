// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Biome } from './generate'

/** Any audio node or param: every method returns another one, so graphs can be wired up without a sound card. */
const node = (): unknown => new Proxy({}, { get: (t, k) => (k in t ? Reflect.get(t, k) : (k === 'connect' ? (n: unknown) => n : Object.assign(() => node(), { value: 0, setTargetAtTime() {} }))), set: Reflect.set })

let made: FakeContext[] = []
class FakeContext {
  state = 'running'
  currentTime = 0
  sampleRate = 10
  destination = node()
  constructor() { made.push(this) }
  createBuffer = () => ({ getChannelData: () => new Float32Array(20) })
  createGain = node.bind(null)
  createOscillator = node.bind(null)
  createBufferSource = node.bind(null)
  createBiquadFilter = node.bind(null)
  suspend = async () => { this.state = 'suspended' }
  resume = async () => { this.state = 'running' }
}

beforeEach(() => {
  made = []
  vi.useFakeTimers()
  vi.resetModules()
  vi.stubGlobal('AudioContext', FakeContext)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('suspends audio when muted or finished, and wakes it when sound comes back', async () => {
  const { createSoundscape } = await import('./audio')
  window.dispatchEvent(new Event('pointerdown'))
  const s = createSoundscape()
  const at = (master: number) => s.update({ volume: { master, ambience: 1, footsteps: 1 }, biome: Biome.Grass, mode: 'rest' })
  at(1)
  expect(made).toHaveLength(1)
  vi.advanceTimersByTime(10_000)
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
