import { STORE_VERSION, migrate } from './migrate'
import { type Prefs, normalizePrefs } from './prefs'
import type { ActivityCategory } from './store'
import type { CompletedSession } from './session/engine'

/** What a save file carries. A session in progress is left out: it only makes sense on the device it ran on. */
export interface SaveData {
  categories: ActivityCategory[]
  sessions: CompletedSession[]
  worldSaves: Record<string, unknown>
  sound: boolean
  prefs: Prefs
}

const APP = 'small-hours'

export function exportSave(data: SaveData, now: number): string {
  const { categories, sessions, worldSaves, sound, prefs } = data
  return JSON.stringify({ app: APP, version: STORE_VERSION, exportedAt: now, data: { categories, sessions, worldSaves, sound, prefs } }, null, 2)
}

export const exportFilename = (now: number) => `small-hours-${new Date(now).toISOString().slice(0, 10)}.json`

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const isStr = (v: unknown) => typeof v === 'string'

/** Reads a save file. Never throws: a bad file comes back as an error message for the user. */
export function parseSave(text: string): { data: SaveData } | { error: string } {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    return { error: "That file isn't valid JSON." }
  }
  if (!isObject(file) || file.app !== APP || !isObject(file.data) || !isNum(file.version)) {
    return { error: "That doesn't look like a Small Hours save file." }
  }
  if ((file.version as number) > STORE_VERSION) {
    return { error: 'This save comes from a newer version of Small Hours. Update the app and try again.' }
  }
  const d = migrate(file.data, file.version as number)
  if (!isObject(d)) return { error: 'The save data could not be read.' }
  const { categories, sessions, worldSaves, sound, prefs } = d
  const ok =
    Array.isArray(categories) && categories.every((c) => isObject(c) && isStr(c.id) && isStr(c.name)) &&
    Array.isArray(sessions) &&
    sessions.every((s) => isObject(s) && isStr(s.id) && isStr(s.worldId) && isNum(s.startedAt) && isNum(s.endedAt) && isNum(s.creditedMs)) &&
    isObject(worldSaves)
  if (!ok) return { error: 'The save data is incomplete or damaged.' }
  return {
    data: {
      categories: categories as ActivityCategory[],
      sessions: sessions as CompletedSession[],
      worldSaves: worldSaves as Record<string, unknown>,
      sound: sound === true,
      prefs: normalizePrefs(prefs),
    },
  }
}
