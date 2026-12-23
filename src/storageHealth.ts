import { useSyncExternalStore } from 'react'
import type { StateStorage } from 'zustand/middleware'

// Whether the browser is currently accepting our saves. A full or blocked localStorage throws on write; left
// uncaught, that throw escapes from inside a store action (persist writes synchronously) and can stop, say,
// "End session" halfway, after the session is closed but before its world is credited.

let failing = false
const listeners = new Set<() => void>()

const setFailing = (v: boolean) => {
  if (failing === v) return
  failing = v
  listeners.forEach((l) => l())
}

export const storageFailing = () => failing

export function subscribeStorage(l: () => void) {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** True while the last attempt to save failed. Clears by itself once a save goes through again. */
export const useStorageFailing = () => useSyncExternalStore(subscribeStorage, storageFailing, () => false)

/**
 * A localStorage that never throws: failures are recorded for the UI instead, and the app carries on
 * with its in-memory state. `get` is called each time, as just touching `window.localStorage` can throw
 * where storage is blocked.
 */
export function safeStorage(get: () => Storage): StateStorage {
  return {
    getItem: (name) => {
      try {
        return get().getItem(name)
      } catch {
        setFailing(true)
        return null
      }
    },
    setItem: (name, value) => {
      try {
        get().setItem(name, value)
        setFailing(false)
      } catch {
        setFailing(true)
      }
    },
    removeItem: (name) => {
      try {
        get().removeItem(name)
      } catch {
        // Nothing to warn about: there was nothing we could keep anyway.
      }
    },
  }
}

const manager = () => (typeof navigator === 'undefined' ? undefined : navigator.storage)

/** Whether the browser has promised not to clear our data by itself. Undefined when it can't say. */
export async function storagePersisted(): Promise<boolean | undefined> {
  try {
    return await manager()?.persisted?.()
  } catch {
    return undefined
  }
}

/**
 * Asks the browser to keep our data when it runs low on space. Called as a session ends, when there is something to
 * keep. Some browsers show a prompt, so it is asked after the first session and then only every tenth.
 */
export async function askToPersist(sessionCount: number) {
  if (sessionCount % 10 !== 1) return
  try {
    if ((await storagePersisted()) === false) await manager()?.persist?.()
  } catch {
    // Refused or unsupported: saves work as before.
  }
}
