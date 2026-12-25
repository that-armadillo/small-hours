import type { Palette } from './cosmetics'
import { STEP_PX, WALK_FRAMES, footAt } from './gait'

// Pixel-art traveler: each frame is a char map, anchored at its feet. Front-facing at rest,
// in profile while walking to the right; the pack is on the left either way.
export const PAL: Record<string, number> = {
  H: 0x6b4423, h: 0x93653a, s: 0xf5c690, S: 0xe0a46c, e: 0x15110e, // hair, skin, eyes
  g: 0x2f5a2a, G: 0x1f3a1c, l: 0x4a7a3c, // cloak
  b: 0x6b4a2a, y: 0xc98a1a, p: 0x7a4f30, // belt, buckle, pack
  t: 0x8a5a3c, k: 0x4a2e18, // trousers, boots (sitting)
  f: 0x6e4630, F: 0x3a2312, n: 0xa8794f, N: 0x5e3b20, // far leg, near leg: different shades so they visibly cross
}
const HEAD = [
  '....HHHHHHH.....',
  '...HhhHHhHHH....',
  '..HHhHHHHhHHH...',
  '..HHHHsssssHH...',
  '..HHHsssssssH...',
  '..HHHssessesH...',
  '..HHHssessesH...',
  '...HSsssssSs....',
  '.....SssssSs....',
]
const TORSO = [
  '..GGlllllllllGG.',
  '.GGggggssssggGG.',
  'ppGgggggggggggG.',
  'ppGggggggggggGG.',
  'ppGGgggggggggGs.',
  '..GGbbbbbbyybGs.',
  '..GGggggggggGG..',
  '..GGgggggggggGG.',
  '...GGGGGGGGGG...',
]
const IDLE = ['......ff.nn.....', '......ff.nn.....', '.....FFF.NNN....', '.....FFFF.NNNN..']
const HEAD_SHUT = HEAD.map((r) => r.replaceAll('e', 'S'))

const SIDE_HEAD = [
  '....HHHHHHH.....',
  '..HHhhHHhHHH....',
  '..HhHHHHhHHHH...',
  '.HHHHHHHHHHsH...',
  '.HHHHHHHsssss...',
  '.HHHHHHsssess...',
  '.HHhHHSsssesss..',
  '..HHHHSssssss...',
  '...HH..Sssss....',
]
const SIDE_TORSO = [
  '....GGllllllG...',
  '..ppGgggggggg...',
  '.pppGggggggggG..',
  '.pppGggggggggG..',
  '.pppGggggggggG..',
  '..ppGbbbbbbyyb..',
  '...GggggggggggG.',
  '...GggggggggggG.',
  '...GGGGGGGGGGG..',
]
/** The cloak's hem swings back a touch as the body moves over the planted foot. */
const SIDE_TORSO_SWAY = SIDE_TORSO.map((r, i) => (i === 7 ? '..GgggggggggggG.' : i === 8 ? '..GGGGGGGGGGG...' : r))
const HIP = 8
const LEG_ROWS = 4
/** Empty rows over the head, so the body has somewhere to go as it rises. */
const HEADROOM = 1

/** One walking frame: the body rises over the planted foot, each leg reaches for its own foot, the arm swings against the near leg. */
function sideFrame(near: { x: number; lift: number }, far: { x: number; lift: number }, rise: number, sway: boolean): string[] {
  const body = [...SIDE_HEAD, ...(sway ? SIDE_TORSO_SWAY : SIDE_TORSO)]
  const lower = HEADROOM - rise
  const rows = Array.from({ length: HEADROOM + body.length + LEG_ROWS }, () => Array<string>(16).fill('.'))
  const ground = rows.length - 1
  const put = (x: number, y: number, ch: string) => {
    if (rows[y] && x >= 0 && x < 16) rows[y][x] = ch
  }
  const leg = (foot: { x: number; lift: number }, cloth: string, boot: string) => {
    const sole = ground - foot.lift
    const top = body.length - 1 + lower
    for (let y = top; y < sole - 1; y++) {
      const x = HIP + Math.round((foot.x * (y - top)) / (sole - 1 - top))
      put(x - 1, y, cloth)
      put(x, y, cloth)
    }
    for (let x = -1; x <= 1; x++) put(HIP + foot.x + x - 1, sole - 1, boot)
    for (let x = -1; x <= 2; x++) put(HIP + foot.x + x - 1, sole, boot)
  }
  leg(far, 'f', 'F')
  leg(near, 'n', 'N')
  body.forEach((r, y) => [...r].forEach((ch, x) => ch !== '.' && put(x, y + lower, ch)))
  const swing = -near.x * 0.7
  for (let i = 0; i < 5; i++) {
    const x = HIP - 1 + Math.round((swing * i) / 4)
    const y = 11 + i + lower
    put(x, y, 'G')
    put(x + 1, y, i < 4 ? 'l' : 's')
    if (i === 4) put(x, y, 's')
  }
  return rows.map((r) => r.join(''))
}

const walking = Object.fromEntries(
  Array.from({ length: WALK_FRAMES }, (_, f) => {
    // Highest as the feet pass each other, lowest with them furthest apart.
    const passing = f % STEP_PX >= 2 && f % STEP_PX <= 6
    return [`walk${f}`, sideFrame(footAt(f), footAt(f + STEP_PX), passing ? 1 : 0, passing)]
  }),
)

export const FRAMES: Record<string, string[]> = {
  idle: [...HEAD, ...TORSO, ...IDLE],
  blink: [...HEAD_SHUT, ...TORSO, ...IDLE],
  /** In profile with both feet down: the moment between walking and turning to face us. */
  side: sideFrame({ x: 1, lift: 0 }, { x: -1, lift: 0 }, 0, false),
  ...walking,
  /** On the way down to sit, or back up. */
  crouch: [...HEAD, ...TORSO, '.....fff.nnn....', '.....FFFF.NNNN..'],
  sit: [...HEAD, ...TORSO, '....tttttttttt..', '....ttttttttkkkk'],
  sitBlink: [...HEAD_SHUT, ...TORSO, '....tttttttttt..', '....ttttttttkkkk'],
  cheer: [
    '.s............s.',
    '.s............s.',
    ...HEAD.map((r) => r.slice(0, 1) + 's' + r.slice(2, 14) + 's' + r.slice(15)),
    '.sGGlllllllllGs.',
    ...TORSO.slice(1, 4),
    'ppGGgggggggggGG.',
    '..GGbbbbbbyybGG.',
    ...TORSO.slice(6),
    ...IDLE,
  ],
}

/** Draws one frame at `px` canvas pixels per sprite pixel; same chars and palette as the journey scene. */
export function drawTraveler(canvas: HTMLCanvasElement, palette: Palette, px: number, frame = 'idle') {
  const rows = FRAMES[frame]
  const pal: Record<string, number> = { ...PAL, G: palette.cloak[0], g: palette.cloak[1], l: palette.cloak[2] }
  canvas.width = rows[0].length * px
  canvas.height = rows.length * px
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/(.)\1*/g)) {
      const c = pal[m[1]]
      if (c === undefined) continue
      ctx.fillStyle = '#' + c.toString(16).padStart(6, '0')
      ctx.fillRect(m.index! * px, y * px, m[0].length * px, px)
    }
  })
}
