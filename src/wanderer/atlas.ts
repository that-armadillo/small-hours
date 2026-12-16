import { type Character, type Point, type PoiType, regionFlavour } from './generate'
import { collected, exploredPercent, foundPois } from './rewards'
import { type WandererSave, regionFor, regionSeed } from './save'

/** One region on the atlas page. Presentation only: everything is read from the save, nothing is stored. */
export interface AtlasRegion {
  index: number
  seed: number
  version: number
  name: string
  character: Character
  /** Share of the map uncovered, places spotted, and places in the region. */
  pct: number
  found: number
  places: number
  /** Places reached there, and the keepsakes first picked up there. */
  reached: number
  reachedIds: string[]
  keepsakes: PoiType[]
  current: boolean
  explored?: string
  position?: Point
}

/** Journal ids carry their region ("r2-poi-3-4"); the first region has no prefix. */
export const regionIndexOf = (poiId: string) => Number(/^r(\d+)-/.exec(poiId)?.[1] ?? 0)

const CHARACTER_LINES: Record<Character, string> = {
  Meadows: 'Open meadows of villages, mills and orchards',
  Hollows: 'Sheltered hollows of shrines, ponds and quiet woods',
  Heights: 'High country of caves, falls and wide views',
  Marches: 'Old borderlands of ruins, watchtowers and roadside camps',
}
export const describeCharacter = (c: Character) => CHARACTER_LINES[c]

/** Every region visited, the one the traveler is in first, then the ones left behind, newest first. */
export function atlas(save: WandererSave): AtlasRegion[] {
  const journal = save.journal ?? []
  const here = save.region ?? 0
  // A keepsake belongs to the region where its kind was first reached.
  const firstOfKind = new Map<PoiType, number>()
  for (const t of collected(journal)) {
    const first = [...journal].sort((a, b) => a.at - b.at).find((e) => e.type === t)
    if (first) firstOfKind.set(t, regionIndexOf(first.poiId))
  }
  const entry = (index: number, nums: { pct: number; found: number; places: number }): AtlasRegion => {
    const seed = regionSeed(save.seed, index)
    const { name, character } = regionFlavour(seed)
    const reachedEntries = journal.filter((e) => regionIndexOf(e.poiId) === index)
    const current = index === here
    return {
      index,
      seed,
      version: save.version,
      name,
      character: character.noun,
      ...nums,
      reached: reachedEntries.length,
      reachedIds: reachedEntries.map((e) => e.poiId),
      keepsakes: [...firstOfKind].filter(([, r]) => r === index).map(([t]) => t),
      current,
      ...(current ? { explored: save.explored, position: save.position } : {}),
    }
  }
  const pois = regionFor(save).pois
  const now = entry(here, { pct: exploredPercent(save.explored), found: foundPois(save, pois).length, places: pois.length })
  // `past` holds one summary per region left, in order, so its position is the region's index.
  const past = (save.past ?? []).map((r, i) => entry(i, r)).reverse()
  return [now, ...past]
}
