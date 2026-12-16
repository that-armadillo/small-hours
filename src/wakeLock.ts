import { useEffect } from 'react'

// Keeps the screen on while a session runs. Presentation only: the session engine never knows about it.
// Browsers drop the lock whenever the page is hidden, so it is asked for again each time the page comes back.

type Sentinel = { release(): Promise<void> }
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> }

const api = (): WakeLockApi | undefined =>
  typeof navigator !== 'undefined' && 'wakeLock' in navigator ? (navigator as unknown as { wakeLock: WakeLockApi }).wakeLock : undefined

/** Holds a screen wake lock while `on` is true and the page is visible. Without the API it does nothing. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    const wl = api()
    if (!on || !wl) return
    let held: Sentinel | undefined
    let done = false
    const acquire = () => {
      if (done || held || document.visibilityState !== 'visible') return
      wl.request('screen').then(
        (s) => {
          // Paused or finished while the request was pending: let it go straight away.
          if (done) void s.release().catch(() => {})
          else held = s
        },
        () => {}, // refused (battery saver, permissions policy): carry on without it
      )
    }
    const onVisibility = () => {
      // The browser has already released it on hide; forget it so the next show asks again.
      if (document.visibilityState === 'hidden') held = undefined
      else acquire()
    }
    acquire()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', onVisibility)
      void held?.release().catch(() => {})
      held = undefined
    }
  }, [on])
}
