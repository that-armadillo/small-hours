import type { PoiType } from './generate'

// A few gentle lines per kind of place. Derived from the place, never stored, so adding lines needs no migration.
const TALES: Record<PoiType, string[]> = {
  watchtower: ['Someone left a kettle on the top step.', 'The view is said to reach all the way home.', 'Its lamp has never needed lighting.'],
  ruins: ['Moss has been tidying these walls for years.', 'Travelers say the stones hum on quiet evenings.', 'A swallow has nested in every window.'],
  village: ['Smoke curls from every chimney, whatever the hour.', 'They keep a bench by the gate for visitors.', 'Bread is shared here before names are.'],
  campsite: ['The embers are still warm, as if expecting you.', 'A pile of dry wood waits for whoever comes next.', 'Someone carved "rest well" into the log.'],
  windmill: ['Its sails turn even when the air is still.', 'The miller leaves the door unlatched.', 'Flour dust drifts down like slow snow.'],
  orchard: ['Fruit here ripens a little differently for each visitor.', 'The trees lean in to listen.', 'Bees work the blossoms without hurry.'],
  clearing: ['Sunlight pools here and stays a while.', 'The grass is flat where something has napped.', 'Even the birds lower their voices.'],
  shrine: ['Small offerings of pebbles and ribbon crowd the steps.', 'A bell rings once, softly, when you arrive.', 'Nobody remembers who first tended it.'],
  'ancient-tree': ['Its roots are older than the path.', 'Hollows in the trunk hold folded notes.', 'It is said to remember every traveler.'],
  hermitage: ['The door is propped open with a book.', 'Tea steeps on the sill, always just ready.', 'The hermit left a note: "back soon, stay a while".'],
  pond: ['Lily pads drift like tiny green boats.', 'The water is clear enough to count the stones.', 'Dragonflies keep the surface company.'],
  cave: ['Cool air breathes out of the dark.', 'Crystals catch a light that is not there.', 'An echo here answers kindly.'],
  overlook: ['The whole region lies spread out like a quilt.', 'Clouds pass below, close enough to wave at.', 'A flat stone seat has been worn smooth.'],
  'standing-stones': ['The stones lean together as if sharing a secret.', 'At dusk their shadows point somewhere kind.', 'Warm to the touch, even in cold weather.'],
  'hot-spring': ['Steam rises in slow, lazy ribbons.', 'The water is exactly as warm as you need.', 'Smooth stones ring the edge for sitting.'],
}

/** One line of local lore for a place, the same every time for the same place. */
export function tale(type: PoiType, poiId: string): string {
  let h = 0
  for (const ch of poiId) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0
  const lines = TALES[type]
  return lines[h % lines.length]
}
