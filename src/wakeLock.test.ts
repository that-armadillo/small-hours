// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useWakeLock } from './wakeLock'

const setVisibility = (state: 'hidden' | 'visible') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}
const flush = () => new Promise((r) => setTimeout(r, 0))

function fakeApi() {
  const release = vi.fn(() => Promise.resolve())
  const request = vi.fn(() => Promise.resolve({ release }))
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
  return { request, release }
}

describe('useWakeLock', () => {
  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).wakeLock
    setVisibility('visible')
  })

  it('holds a lock while on, releases it when turned off', async () => {
    const { request, release } = fakeApi()
    const { rerender } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: true } })
    await flush()
    expect(request).toHaveBeenCalledTimes(1)
    rerender({ on: false })
    expect(release).toHaveBeenCalledTimes(1)
  })

  it('asks again when the page comes back into view', async () => {
    const { request } = fakeApi()
    renderHook(() => useWakeLock(true))
    await flush()
    setVisibility('hidden')
    setVisibility('visible')
    await flush()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('releases a lock granted after the session already stopped', async () => {
    const { request, release } = fakeApi()
    const { unmount } = renderHook(() => useWakeLock(true))
    unmount() // before the request resolves
    await flush()
    expect(request).toHaveBeenCalledTimes(1)
    expect(release).toHaveBeenCalledTimes(1)
  })

  it('does nothing without the API', () => {
    expect(() => renderHook(() => useWakeLock(true)).unmount()).not.toThrow()
  })
})
