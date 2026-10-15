import type { Palette } from './cosmetics'

// Pixel-art traveler: each frame is a char map, anchored at its feet. Front-facing, pack peeking out on the left.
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
// Hand swings with the stride, so the swapped torso lowers it one row.
const TORSO_B = TORSO.map((r, i) => (i === 4 ? 'ppGGgggggggggGG.' : i === 6 ? '..GGggggggggGs..' : r))
const IDLE = ['......ff.nn.....', '......ff.nn.....', '.....FFF.NNN....', '.....FFFF.NNNN..']
// Walk cycle: contact, pass, contact (legs swapped), pass. Each leg is its own shade, so the swap reads as crossing.
export const FRAMES: Record<string, string[]> = {
  idle: [...HEAD, ...TORSO, ...IDLE],
  a: [...HEAD, ...TORSO, '.......ffnn.....', '......ff.nn.....', '.....FF...NN....', '....FFFF..NNNN..'],
  p1: [...HEAD, ...TORSO_B, '.......nnff.....', '.......nn.ff....', '.......NN.FFF...', '......NNNN......'],
  b: [...HEAD, ...TORSO_B, '.......nnff.....', '......nn..ff....', '.....NN...FF....', '....NNNN..FFFF..'],
  p2: [...HEAD, ...TORSO, '.......ffnn.....', '.......ff.nn....', '.......FF.NNN...', '......FFFF......'],
  sit: [...HEAD, ...TORSO, '....tttttttttt..', '....ttttttttkkkk'],
  cheer: [
    '.s............s.',
    '.s............s.',
    ...HEAD.map((r, i) => (i < 2 ? r : r.slice(0, 1) + 's' + r.slice(2, 14) + 's' + r.slice(15))),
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
