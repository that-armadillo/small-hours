// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { silentWav, useMediaKeys } from './mediaKeys'

const handlers = new Map<string, (() => void) | null>()
const session = {
  playbackState: 'none',
  metadata: null,
  setActionHandler: (a: string, h: (() => void) | null) => void handlers.set(a, h),
}
const play = vi.fn(() => Promise.resolve())
const pause = vi.fn()
const onPlay = vi.fn()
const onPause = vi.fn()
const mount = (on: boolean, paused = false) =>
  renderHook((p) => useMediaKeys({ ...p, label: 'Reading', onPlay, onPause }), { initialProps: { on, paused } })

describe('useMediaKeys', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    handlers.clear()
    session.playbackState = 'none'
    Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: session })
    HTMLMediaElement.prototype.play = play
    HTMLMediaElement.prototype.pause = pause
    URL.createObjectURL = () => 'blob:x'
  })
  afterEach(() => {
    cleanup()
    delete (navigator as unknown as Record<string, unknown>).mediaSession
  })

  it('never touches media playback while the sound is off', () => {
    mount(false)
    expect(play).not.toHaveBeenCalled()
    expect(handlers.size).toBe(0)
  })

  it('passes the keys on and follows the session', () => {
    const { rerender } = mount(true)
    expect(session.playbackState).toBe('playing')
    handlers.get('pause')!()
    expect(onPause).toHaveBeenCalledTimes(1)
    rerender({ on: true, paused: true })
    expect(session.playbackState).toBe('paused')
    expect(pause).toHaveBeenCalled()
    handlers.get('play')!()
    expect(onPlay).toHaveBeenCalledTimes(1)
  })

  it('lets go when the session ends', () => {
    mount(true).unmount()
    expect(session.playbackState).toBe('none')
    expect(handlers.get('play')).toBeNull()
    expect(handlers.get('pause')).toBeNull()
  })

  it('does nothing without the API', () => {
    delete (navigator as unknown as Record<string, unknown>).mediaSession
    expect(() => mount(true).unmount()).not.toThrow()
  })
})

it('silentWav is a valid ten-second WAV header', () => {
  const v = new DataView(silentWav())
  expect(v.byteLength).toBe(44 + 80_000)
  expect(v.getUint32(40, true) / v.getUint32(28, true)).toBe(10)
})
