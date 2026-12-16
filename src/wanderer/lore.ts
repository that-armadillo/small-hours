import type { Character, PoiType } from './generate'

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
  inn: ['There is always one more chair by the fire.', 'The innkeeper remembers how you take your tea.', 'Muddy boots line the porch like old friends.', 'The sign creaks a welcome in any wind.'],
  well: ['Coins at the bottom glint like a second sky.', 'The bucket rope is worn soft by many hands.', 'Drop a pebble and the well hums back.', 'The water tastes faintly of rain.'],
  'mushroom-ring': ['Nobody steps inside the ring, out of politeness.', 'The caps glow faintly once the light goes.', 'It grows a little wider every spring.', 'Small footprints circle it, too small for boots.'],
  lodge: ['Fresh shavings curl on the doorstep.', 'Axes hang in a neat row, polished and resting.', 'Someone stacked the logs by size, lovingly.', 'A pot of stew is kept going for whoever passes.'],
  waterfall: ['The spray paints a small rainbow most afternoons.', 'Behind the water, the rock is dry and warm.', 'It never stops talking, and never says anything unkind.', 'Ferns lean in close to catch the mist.'],
  'shepherd-hut': ['The flock grazes as if time were optional.', 'A crook leans by the door, ready for the next walk.', 'Inside, every shelf holds a carved sheep.', 'The shepherd counts stars instead of sheep.'],
}

/**
 * Small happenings on the road: someone met, something found. At most one per arrival, picked from the
 * session and place ids, so it is the same every time and never stored. About two arrivals in five have one.
 */
const WAYSIDE: string[] = [
  'You shared the road for a while with a tinker humming an old tune.',
  'A folded note under a stone read: "It gets lovely just ahead."',
  'A fox watched you pass, then went back to its nap.',
  'You met a mapmaker who swapped a shortcut for a story.',
  'Someone had left a ripe pear on a fence post, with a little sign: "for you".',
  'A traveling musician taught you one line of a song you still remember.',
  'You found a feather tucked into a signpost, pointing the way you were going.',
  'An old woman with a basket of eggs wished you a good journey.',
  'A child waved from a hayrick and you waved back.',
  'You found a pressed flower inside a lost glove, and left the glove on a branch.',
  'A pilgrim shared a handful of roasted chestnuts.',
  'Chalk arrows on the stones, drawn by some kind stranger, led the way.',
]

/** The wayside happening on the way to an arrival, if there was one. */
export function wayside(sessionId: string, poiId: string): string | undefined {
  const h = mix(`${sessionId}|${poiId}`)
  return h % 5 < 2 ? WAYSIDE[Math.floor(h / 5) % WAYSIDE.length] : undefined
}

/** String hash with the bits mixed: with a multiplier of 31 alone, the low bits only track the character sum. */
function mix(text: string) {
  let h = 0
  for (const ch of text) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  return (h ^ (h >>> 13)) >>> 0 // `^=` alone makes h signed again, and a negative h picked no line at all
}

// Lines about the country itself, mixed in for about a third of the places in a region.
const COUNTRY_TALES: Record<Character, string[]> = {
  Meadows: ['Everyone in these meadows keeps early hours.', 'The grass here grows toward visitors.', 'Even the fences seem to be waving.'],
  Hollows: ['Sound settles softly in these hollows.', 'Lantern-moths gather here at dusk.', 'The paths wind on purpose, to slow you down.'],
  Heights: ['The air up here makes every thought feel lighter.', 'Wind carries news from the next ridge over.', 'The sky seems close enough to borrow.'],
  Marches: ['These borderlands have been quiet for as long as anyone recalls.', 'Old boundary stones lean in the grass, forgiven.', 'Nobody guards the marches now but the herons.'],
}

/** One line of local lore for a place, the same every time for the same place. */
export function tale(type: PoiType, poiId: string, character?: Character): string {
  const h = mix(poiId)
  const lines = character && h % 3 === 0 ? COUNTRY_TALES[character] : TALES[type]
  return lines[Math.floor(h / 3) % lines.length]
}
