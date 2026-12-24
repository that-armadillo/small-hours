import { Biome, type PointOfInterest, type PoiType, SIZE, tileIndex } from './generate'
import { type JournalEntry, regionIndexOf } from './journal'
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
  /** Places reached in the region the traveler is in. */
  reachedHere: number
  /** Share of the map uncovered, 0–100. */
  exploredPct: number
  keepsakes: number
  keepsakeKinds: number
  /** Across every region visited, so moving on never takes an achievement back. */
  foundTotal: number
  bestPct: number
  /** A region (this one or one left behind) with every place spotted. */
  sawAll: boolean
  /** The same, with every place reached. */
  reachedAll: boolean
  regions: number
  /** Biomes with at least one arrival. */
  biomesReached: number
  /** Arrivals in grass, forest and hills, counting at most HOME_IN of each. */
  atHome: number
  /** Months of the year (of any year) with an arrival. */
  months: number
  /** Longest single session that ended in an arrival. */
  longestArrivalMs: number
}

export interface Achievement {
  id: string
  name: string
  hint: string
  earned: (s: Stats) => boolean
  /** How far along a long goal is, for the ones that take many regions. */
  progress?: (s: Stats) => { have: number; of: number }
}

/** Arrivals in each kind of country that count toward "At home anywhere". */
const HOME_IN = 10
const LAND = [Biome.Grass, Biome.Forest, Biome.Hills]

/** A long goal: earned once `have` gets to `of`. */
const longGoal = (id: string, name: string, hint: string, of: number, have: (s: Stats) => number): Achievement => ({
  id, name, hint, earned: (s) => have(s) >= of, progress: (s) => ({ have: Math.min(have(s), of), of }),
})

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-steps', name: 'First steps', hint: 'Reach your first place.', earned: (s) => s.reached >= 1 },
  { id: 'wide-eyed', name: 'Wide-eyed', hint: 'Spot 5 places.', earned: (s) => s.foundTotal >= 5 },
  { id: 'many-lands', name: 'Many lands', hint: 'Reach places in 3 kinds of country.', earned: (s) => s.biomesReached >= 3 },
  { id: 'collector', name: 'Pocketful', hint: 'Gather 5 keepsakes.', earned: (s) => s.keepsakes >= 5 },
  { id: 'long-road', name: 'The long road', hint: 'Reach a place in one session of an hour or more.', earned: (s) => s.longestArrivalMs >= 3_600_000 },
  { id: 'cartographer', name: 'Cartographer', hint: 'Uncover a quarter of the map.', earned: (s) => s.bestPct >= 25 },
  { id: 'all-seen', name: 'Nothing hidden', hint: 'Spot every place in the region.', earned: (s) => s.sawAll },
  { id: 'new-horizons', name: 'New horizons', hint: 'Move on to a second region.', earned: (s) => s.regions >= 2 },
  // The long goals. None has a deadline, and none is lost by staying away.
  { id: 'every-door', name: 'Every door', hint: 'Reach every place in one region.', earned: (s) => s.reachedAll },
  longGoal('well-trodden', 'Well trodden', 'Reach 25 places.', 25, (s) => s.reached),
  longGoal('far-country', 'Far country', 'Walk in 5 regions.', 5, (s) => s.regions),
  longGoal('at-home', 'At home anywhere', `Reach ${HOME_IN} places each in grassland, forest and hills.`, HOME_IN * LAND.length, (s) => s.atHome),
  longGoal('round-the-year', 'Round the year', 'Reach a place in each month, in any year.', 12, (s) => s.months),
  longGoal('full-pack', 'A full pack', 'Gather every keepsake.', Object.keys(KEEPSAKES).length, (s) => s.keepsakes),
  longGoal('hundred-places', 'A hundred places', 'Reach 100 places.', 100, (s) => s.reached),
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
  const reachedIn = (region: number) => arrivals.filter((e) => regionIndexOf(e.poiId) === region).length
  const reachedHere = reachedIn(save.region ?? 0)
  return {
    found,
    places: pois.length,
    reached: arrivals.length,
    reachedHere,
    exploredPct: pct,
    keepsakes: collected(journal).length,
    keepsakeKinds: Object.keys(KEEPSAKES).length,
    foundTotal: past.reduce((n, r) => n + r.found, 0) + found,
    bestPct: Math.max(pct, ...past.map((r) => r.pct)),
    sawAll: found === pois.length || past.some((r) => r.found === r.places),
    // `past` holds one summary per region left, in order, so its position is the region's index.
    reachedAll: reachedHere === pois.length || past.some((r, i) => reachedIn(i) === r.places),
    regions: past.length + 1,
    biomesReached: new Set(arrivals.map((e) => e.biome)).size,
    atHome: LAND.reduce((n, b) => n + Math.min(HOME_IN, arrivals.filter((e) => e.biome === b).length), 0),
    months: new Set(arrivals.map((e) => new Date(e.at).getMonth())).size,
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
