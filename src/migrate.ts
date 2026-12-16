/** Current persisted schema version. Bump it and add a step to `migrate` when the stored shape changes. */
import { SOUND_ON, normalizePrefs } from './prefs'

export const STORE_VERSION = 5

/**
 * Brings a persisted blob from an older schema up to STORE_VERSION, one step per version.
 * Never drops data: unknown fields pass through, and unreadable input is returned as-is.
 */
export function migrate(persisted: unknown, version: number): unknown {
  if (!persisted || typeof persisted !== 'object') return persisted
  let state = persisted as Record<string, unknown>
  if (version < 2) {
    // v1 -> v2: no shape change. This step exists so the next change has somewhere to go.
    state = { ...state }
  }
  if (version < 3) {
    // v2 -> v3: preferences (motion, Start defaults) live in one `prefs` object.
    state = { ...state, prefs: normalizePrefs(state.prefs) }
  }
  if (version < 4) {
    // v3 -> v4: categories may carry `archived: true`. Older ones simply have none, so nothing changes.
    state = { ...state }
  }
  if (version < 5) {
    // v4 -> v5: the on/off `sound` switch becomes a master volume in prefs (on carries over as SOUND_ON, off as 0).
    // Sessions may now carry `untilArrival: true`; older ones simply have none.
    const { sound, ...rest } = state
    const prefs = normalizePrefs(rest.prefs)
    state = { ...rest, prefs: { ...prefs, volume: { ...prefs.volume, master: sound === true ? SOUND_ON : 0 } } }
  }
  return state
}
