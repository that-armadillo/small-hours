import { type PointOfInterest, type PoiType, SIZE, tileIndex } from './generate'
import type { JournalEntry } from './journal'
import { type WandererSave, regionFor } from './save'

/**
 * Everything here is derived from the explored mask and the journal, so nothing extra is stored,
 * nothing needs a migration, and a reward can't be granted twice. No streaks, no penalties.
 */

/** One keepsake per kind of place, picked up the first time the traveler reaches one. */
export const KEEPSAKES: Record<PoiType, string> = {
  watchtower: 'Brass spyglass',
  ruins: 'Carved stone',
  village: 'Loaf of bread',
  campsite: 'Tin cup',
  windmill: 'Sack of flour',
  orchard: 'Red apple',
  clearing: 'Wild flower',
  shrine: 'Paper charm',
  'ancient-tree': 'Old acorn',
  hermitage: 'Candle stub',
  pond: 'Smooth pebble',
  cave: 'Glittering crystal',
  overlook: 'Folded map',
  'standing-stones': 'Rune chip',
  'hot-spring': 'Warm towel',
  inn: 'Brass room key',
  well: 'Wishing coin',
  'mushroom-ring': 'Tiny silver bell',
  lodge: 'Curl of wood shaving',
  waterfall: 'Wet heron feather',
  'shepherd-hut': 'Tuft of wool',
}

export interface Stats {
  /** Places whose tile has been uncovered, and the total in the region. */
  found: number
  places: number
  reached: number
  /** Share of the map uncovered, 0–100. */
  exploredPct: number
  keepsakes: number
  keepsakeKinds: number
  /** Across every region visited, so moving on never takes an achievement back. */
  foundTotal: number
  bestPct: number
  /** A region (this one or one left behind) with every place spotted. */
  sawAll: boolean
  regions: number
  /** Biomes with at least one arrival. */
  biomesReached: number
  /** Longest single session that ended in an arrival. */
  longestArrivalMs: number
}

export interface Achievement {
  id: string
  name: string
  hint: string
  earned: (s: Stats) => boolean
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-steps', name: 'First steps', hint: 'Reach your first place.', earned: (s) => s.reached >= 1 },
  { id: 'wide-eyed', name: 'Wide-eyed', hint: 'Spot 5 places.', earned: (s) => s.foundTotal >= 5 },
  { id: 'many-lands', name: 'Many lands', hint: 'Reach places in 3 kinds of country.', earned: (s) => s.biomesReached >= 3 },
  { id: 'collector', name: 'Pocketful', hint: 'Gather 5 keepsakes.', earned: (s) => s.keepsakes >= 5 },
  { id: 'long-road', name: 'The long road', hint: 'Reach a place in one session of an hour or more.', earned: (s) => s.longestArrivalMs >= 3_600_000 },
  { id: 'cartographer', name: 'Cartographer', hint: 'Uncover a quarter of the map.', earned: (s) => s.bestPct >= 25 },
  { id: 'all-seen', name: 'Nothing hidden', hint: 'Spot every place in the region.', earned: (s) => s.sawAll },
  { id: 'new-horizons', name: 'New horizons', hint: 'Move on to a second region.', earned: (s) => s.regions >= 2 },
]

const poiExplored = (explored: string, p: PointOfInterest) => explored[tileIndex(p.x, p.y)] === '1'

/** Places seen on the map, whether or not the traveler has reached them yet. */
export function foundPois(save: Pick<WandererSave, 'seed' | 'version' | 'region' | 'explored'>, pois = regionFor(save).pois) {
  return pois.filter((p) => poiExplored(save.explored, p))
}

/** Kinds of place collected, in the order they were first reached. */
export function collected(journal: JournalEntry[] = []): PoiType[] {
  return [...new Set([...journal].sort((a, b) => a.at - b.at).map((e) => e.type))]
}

/** Whole percent of the map uncovered; rounds down so the map caption and the journal always agree. */
export const exploredPercent = (explored: string) =>
  Math.floor((100 * [...explored].filter((c) => c === '1').length) / (SIZE * SIZE))

export function statsFor(save: WandererSave): Stats {
  const pois = regionFor(save).pois
  const journal = save.journal ?? []
  const arrivals = journal.filter((e) => e.poiId)
  const past = save.past ?? []
  const found = foundPois(save, pois).length
  const pct = exploredPercent(save.explored)
  return {
    found,
    places: pois.length,
    reached: arrivals.length,
    exploredPct: pct,
    keepsakes: collected(journal).length,
    keepsakeKinds: Object.keys(KEEPSAKES).length,
    foundTotal: past.reduce((n, r) => n + r.found, 0) + found,
    bestPct: Math.max(pct, ...past.map((r) => r.pct)),
    sawAll: found === pois.length || past.some((r) => r.found === r.places),
    regions: past.length + 1,
    biomesReached: new Set(arrivals.map((e) => e.biome)).size,
    longestArrivalMs: Math.max(0, ...arrivals.map((e) => e.creditedMs)),
  }
}

export const earnedAchievements = (save: WandererSave) => {
  const s = statsFor(save)
  return ACHIEVEMENTS.filter((a) => a.earned(s))
}

/** What a finished expedition newly gave: compares two saves, so a repeat of the same session says nothing. */
export function rewardEvents(before: WandererSave, after: WandererSave): string[] {
  const pois = regionFor(after).pois
  const seen = new Set(foundPois(before, pois).map((p) => p.id))
  const reached = new Set((before.journal ?? []).map((e) => e.poiId))
  const events: string[] = []
  for (const p of foundPois(after, pois)) {
    // The place just reached is covered by the arrival line, so only mention ones spotted on the way.
    if (!seen.has(p.id) && !(after.journal ?? []).some((e) => e.poiId === p.id && !reached.has(p.id))) {
      events.push(`You spotted ${p.name} in the distance.`)
    }
  }
  const had = new Set(collected(before.journal))
  for (const t of collected(after.journal)) if (!had.has(t)) events.push(`Keepsake: ${KEEPSAKES[t]}.`)
  const hadAch = new Set(earnedAchievements(before).map((a) => a.id))
  for (const a of earnedAchievements(after)) if (!hadAch.has(a.id)) events.push(`Achievement: ${a.name}.`)
  return events
}
