import type { Biome, PointOfInterest, PoiType } from './generate'

/** One line per place, written the first time the traveler reaches it. */
export interface JournalEntry {
  poiId: string
  name: string
  type: PoiType
  biome: Biome
  /** When the arrival session ended (ms since epoch). */
  at: number
  /** Credited time of the session that got the traveler there. */
  creditedMs: number
  sessionId: string
}

/** Journal ids carry their region ("r2-poi-3-4"); the first region has no prefix. */
export const regionIndexOf = (poiId: string) => Number(/^r(\d+)-/.exec(poiId)?.[1] ?? 0)

/** Entries come from localStorage, so check the shape before trusting them. */
export function isEntry(v: unknown): v is JournalEntry {
  const e = v as JournalEntry
  return (
    !!e && typeof e.poiId === 'string' && typeof e.name === 'string' && typeof e.type === 'string' &&
    typeof e.biome === 'number' && typeof e.at === 'number' && typeof e.creditedMs === 'number' && typeof e.sessionId === 'string'
  )
}

/** Adds an arrival unless the place is already recorded. One session may reach several places; `travel` guards against a repeated session. */
export function recordArrival(
  journal: JournalEntry[] = [],
  poi: PointOfInterest,
  session: { id: string; creditedMs: number; endedAt?: number },
): JournalEntry[] {
  if (journal.some((e) => e.poiId === poi.id)) return journal
  const entry: JournalEntry = {
    poiId: poi.id, name: poi.name, type: poi.type, biome: poi.biome,
    at: session.endedAt ?? 0, creditedMs: session.creditedMs, sessionId: session.id,
  }
  return [...journal, entry]
}

/** Two arrivals from one session share a time, so the later written comes first. */
export const newestFirst = (journal: JournalEntry[] = []) => [...journal].reverse().sort((a, b) => b.at - a.at)
