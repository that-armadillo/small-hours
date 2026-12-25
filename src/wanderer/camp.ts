import { type Body, type Sky, moonRow } from '../sky'
import { mulberry32 } from './generate'
import { type Color, type Raster, mix, raster } from './raster'
import { FRAMES, PAL } from './sprite'

// The camp: the picture behind Home, Start and Summary. Pure: it lays itself out for a size in art pixels, then paints
// everything once, lit by the fire and the sky. Only the flames, sparks and fireflies move (`campLife`).

/** 'home' is the whole camp; 'side' sits beside a panel; 'foot' is a low strip along the bottom of a phone. */
export type CampKind = 'home' | 'side' | 'foot'
type Spot = { x: number; y: number }
interface Pine extends Spot {
  h: number
}
interface Box extends Spot {
  w: number
  h: number
}

export interface CampLayout {
  kind: CampKind
  w: number
  h: number
  /** The foot of the sky, and where the grass begins. */
  horizon: number
  ground: number
  /** Everything stands around the fire. */
  fire: Spot
  /** How far the firelight reaches. */
  reach: number
  sit: number
  tent?: number
  book?: Spot
  map?: Spot
  post?: number
  pack?: Spot
  village?: number
  observatory?: number
  back: Pine[]
  front: Pine[]
  /** Kept free of stars, for the text over them. */
  quiet: Box[]
  /** Where the sun or moon hangs. Kept clear of the text, so it is only roughly where it really is. */
  orb?: (b: Body) => Spot
  sparks: number
  flies: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t))

/** Screen pixels per art pixel: whole numbers only, so every pixel is square, and the camp fills any window. */
export function campScale(kind: CampKind, width: number, height: number): number {
  if (kind === 'foot') return 3
  if (kind === 'side') return Math.max(2, Math.floor(height / 190))
  return Math.max(2, isTall(width, height) ? Math.min(Math.round(width / 130), Math.floor(height / 215)) : Math.floor(Math.min(width / 300, height / 190)))
}
export const isTall = (width: number, height: number) => width / height < 0.9

/** `scale` only matters where the drawing makes room for text and buttons, which are a fixed size on screen. */
export function campLayout(kind: CampKind, w: number, h: number, scale: number): CampLayout {
  if (kind === 'foot') {
    const fx = Math.round(w / 2)
    return {
      kind, w, h, horizon: 10, ground: 22, fire: { x: fx, y: 42 }, reach: 62, sit: fx - 35, pack: { x: fx + 23, y: 32 },
      back: [{ x: 6, y: 24, h: 40 }, { x: w - 8, y: 24, h: 44 }], front: [], quiet: [], sparks: 8, flies: 3,
    }
  }
  if (kind === 'home' && isTall(w, h)) {
    const ground = h - Math.max(120, 60 + Math.ceil(155 / scale)) // room for the labels and the buttons under them
    const horizon = ground - 40
    const textFoot = Math.ceil(210 / scale)
    const besideText = horizon - 44 < textFoot // a short phone: the hills start behind the text
    const fx = Math.round(w / 2) + 15
    return {
      kind, w, h, horizon, ground, fire: { x: fx, y: ground + 17 }, reach: 90, sit: fx - 38, tent: fx - 77,
      book: { x: fx - 67, y: ground + 44 }, map: { x: fx - 18, y: ground + 39 },
      ...(besideText ? {} : { village: fx - 52, observatory: fx + 4 }),
      back: [{ x: 4, y: ground - 4, h: 40 }, { x: w - 4, y: ground - 4, h: 50 }, { x: w - 17, y: ground - 6, h: 34 }], front: [],
      quiet: [{ x: 0, y: 0, w, h: 20 }, { x: 0, y: 20, w: w * 0.74, h: horizon - 66 }],
      orb: ({ x, up }) => besideText
        ? { x: lerp(w * 0.82, w * 0.92, x), y: lerp(horizon - 12, 34, up) }
        : { x: lerp(w * 0.1, w * 0.9, x), y: lerp(horizon - 12, horizon - 44, up) },
      sparks: 16, flies: 9,
    }
  }
  const ground = Math.round(h * 0.64)
  const horizon = ground - 36
  const fx = Math.round(w * (kind === 'side' ? 0.46 : 0.52))
  const back: Pine[] = [
    { x: 14, y: ground - 4, h: 58 }, { x: 36, y: ground - 6, h: 44 }, { x: 52, y: ground - 7, h: 34 },
    { x: w - 20, y: ground - 4, h: 60 }, { x: w - 38, y: ground - 7, h: 42 }, { x: w - 58, y: ground - 8, h: 30 },
  ]
  // On a wide screen the wood fills in on both sides, so the clearing keeps its size.
  const rnd = mulberry32(5)
  for (let x = 70; x < fx - 118; x += 13 + rnd() * 9) back.push({ x, y: ground - 7, h: 28 + rnd() * 22 })
  for (let x = w - 76; x > fx + 134; x -= 13 + rnd() * 9) back.push({ x, y: ground - 7, h: 28 + rnd() * 22 })
  const common = {
    kind, w, h, horizon, ground, fire: { x: fx, y: ground + 16 }, reach: 108, sit: fx - 38, tent: fx - 108,
    book: { x: fx - 62, y: ground + 32 }, map: { x: fx + 30, y: ground + 24 }, village: fx - 54, observatory: fx + 50,
    front: [{ x: -2, y: ground + 12, h: 120 }, { x: w - 2, y: ground + 14, h: 126 }], sparks: 22, flies: 16,
  }
  if (kind === 'side') {
    return {
      ...common, back: back.filter((p) => p.x > fx), front: common.front.slice(1), quiet: [],
      orb: ({ x, up }) => ({ x: lerp(w * 0.12, w * 0.8, x), y: lerp(horizon - 12, 24, up) }),
    }
  }
  return {
    ...common, back, post: Math.min(fx + 104, w - Math.ceil(170 / scale)),
    quiet: [{ x: w / 2 - 90, y: 24, w: 180, h: 38 }, { x: w / 2 - 128, y: 0, w: 52, h: 20 }, { x: w / 2 + 64, y: 0, w: 64, h: 20 }],
    // East of the headline while it climbs, west of it as it goes down.
    orb: ({ x, up }) => ({ x: x < 0.5 ? lerp(w * 0.12, w * 0.2, x * 2) : lerp(w * 0.8, w * 0.88, x * 2 - 1), y: lerp(horizon - 14, 30, up) }),
  }
}

type Tint = [r: number, g: number, b: number]

/** Colours and light for one time of day. `tint` multiplies what is lit, from deepest shadow to right by the fire. */
interface Light {
  sky: Color[]
  ridge: Color
  far: Color
  window: Color
  slit: Color
  tint: Tint[]
  fire: number
  ambient: number
  flies: number
}

const NIGHT: Light = {
  sky: [0x071a26, 0x0a2431, 0x0e303c, 0x164048, 0x245451], ridge: 0x0c2a33, far: 0x071a22, window: 0xffc766, slit: 0x9fd3d0,
  tint: [[0.13, 0.25, 0.3], [0.3, 0.36, 0.34], [0.62, 0.5, 0.36], [0.92, 0.7, 0.44], [1.12, 0.93, 0.62]], fire: 1, ambient: 0, flies: 1,
}
const DAWN: Light = {
  sky: [0x103039, 0x194249, 0x305758, 0x626f62, 0xa08865], ridge: 0x1c4249, far: 0x12323a, window: 0xe8b468, slit: 0x9fc3bd,
  tint: [[0.26, 0.38, 0.38], [0.42, 0.47, 0.4], [0.66, 0.56, 0.42], [0.9, 0.71, 0.47], [1.1, 0.92, 0.62]], fire: 0.85, ambient: 0.45, flies: 0.3,
}
const DAY: Light = {
  sky: [0x194c59, 0x215b66, 0x2c6a74, 0x447f7e, 0x6c9b90], ridge: 0x2f6466, far: 0x214e53, window: 0x214e53, slit: 0x8fc0ba,
  tint: [[0.4, 0.55, 0.5], [0.56, 0.66, 0.54], [0.72, 0.7, 0.52], [0.9, 0.78, 0.54], [1.08, 0.94, 0.66]], fire: 0.62, ambient: 0.8, flies: 0,
}
const DUSK: Light = {
  sky: [0x0b2534, 0x163443, 0x36444c, 0x69534c, 0x9f6c4a], ridge: 0x1f3540, far: 0x13262f, window: 0xffc766, slit: 0x9fd3d0,
  tint: [[0.24, 0.28, 0.32], [0.42, 0.38, 0.35], [0.68, 0.51, 0.38], [0.93, 0.7, 0.45], [1.12, 0.92, 0.62]], fire: 0.95, ambient: 0.25, flies: 0.7,
}

/** What a full moon does to the shadows: silver, where the fire doesn't reach. */
const MOONLIT: Tint[] = [[0.2, 0.35, 0.42], [0.34, 0.47, 0.5]]

const blend = (a: Light, b: Light, t: number): Light => {
  const n = (x: number, y: number) => x + (y - x) * t
  return {
    sky: a.sky.map((c, i) => mix(c, b.sky[i], t)),
    ridge: mix(a.ridge, b.ridge, t),
    far: mix(a.far, b.far, t),
    window: mix(a.window, b.window, t),
    slit: mix(a.slit, b.slit, t),
    tint: a.tint.map((row, i) => row.map((v, k) => n(v, b.tint[i][k])) as Tint),
    fire: n(a.fire, b.fire),
    ambient: n(a.ambient, b.ambient),
    flies: n(a.flies, b.flies),
  }
}

function lightFor(sky: Sky): Light {
  const l = blend(blend(NIGHT, DAY, sky.light), sky.rising ? DAWN : DUSK, sky.glow)
  // The fire burns down as the night wears on; a bright moon takes over some of its work.
  return {
    ...l,
    fire: l.fire * (1 - 0.16 * sky.deep),
    ambient: l.ambient + 0.6 * sky.moonlight,
    tint: l.tint.map((row, i) => (MOONLIT[i] ? (row.map((v, k) => v + (MOONLIT[i][k] - v) * sky.moonlight) as Tint) : row)),
  }
}

/** Ordered dithering: whether this pixel takes the next shade up, for a value `part` of the way there. */
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
const dither = (x: number, y: number, part: number) => part > (BAYER[y & 3][x & 3] + 0.5) / 16

const ORB_R = 6

export function paintCamp(l: CampLayout, sky: Sky, cloak: [Color, Color, Color]): Raster {
  const { w, h, horizon, ground, fire } = l
  const light = lightFor(sky)
  const out = raster(w, h)

  for (let y = 0; y < horizon + 8; y++) {
    const t = Math.min(0.999, y / horizon) * (light.sky.length - 1)
    const i = Math.floor(t)
    for (let x = 0; x < w; x++) out.px(x, y, light.sky[dither(x, y, t - i) ? i + 1 : i])
  }

  // The same stars every night; more of them come out as it gets darker, fewer under a bright moon.
  const starry = mulberry32(11)
  const count = Math.round((w * horizon) / 330)
  const visible = count * sky.stars * (1 - 0.45 * sky.moonlight)
  for (let i = 0; i < count; i++) {
    const x = Math.floor(starry() * w)
    const y = Math.floor(starry() * starry() * horizon * 0.9)
    const bright = starry() < 0.25
    if (i < visible && !l.quiet.some((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h)) out.px(x, y, bright ? 0xf4e9c8 : 0x6fa09b)
  }

  const orb = (body: Body, strength: number, color: Color, row: (dy: number) => [number, number]) => {
    if (!l.orb || strength <= 0) return
    const at = l.orb(body)
    const [cx, cy] = [Math.round(at.x), Math.round(at.y)]
    for (let dy = -ORB_R; dy < ORB_R; dy++) {
      const [from, to] = row(dy + 0.5)
      for (let x = Math.round(from); x < Math.round(to); x++) out.px(cx + x, cy + dy, mix(out.get(cx + x, cy + dy) ?? color, color, strength))
    }
  }
  const shown = (b: Body) => Math.min(1, Math.max(0, b.up) * 4)
  orb(sky.sun, shown(sky.sun), mix(0xffb868, 0xf2e6b4, sky.light * 2 - 1), (dy) => moonRow(dy, ORB_R, { lit: 1, litRight: true }))
  orb(sky.moon, shown(sky.moon) * (1 - sky.light), 0xe4dcb8, (dy) => moonRow(dy, ORB_R, sky))

  // The far ridge, with the two worlds still to come on it: a village and an observatory.
  const ridge = (x: number) => horizon - 6 + Math.round(5 * Math.sin(x / 31 + 1) + 3 * Math.sin(x / 13))
  if (l.village !== undefined) {
    const base = Math.min(...[0, 12, 24].map((d) => ridge(l.village! + d)))
    ;[[0, 5], [9, 7], [19, 5]].forEach(([d, tall], i) => {
      const x = l.village! + d
      const y = base - tall + 2
      out.rect(x, y, 7, tall + 3, light.far)
      out.poly([[x - 1, y], [x + 3.5, y - 4], [x + 8, y]], light.far)
      // Late at night only one of them is still up.
      out.rect(x + 2, y + 2, 2, 2, i === 1 ? light.window : mix(light.window, light.far, sky.deep))
    })
  }
  if (l.observatory !== undefined) {
    const x = l.observatory
    const y = ridge(x + 8) - 12
    for (let j = 0; j < 9; j++) {
      const half = Math.sqrt(81 - (8 - j) ** 2)
      out.rect(x + 9 - half, y + j, Math.round(2 * half), 1, light.far)
    }
    out.rect(x, y + 9, 18, 4, light.far)
    out.rect(x + 9, y, 3, 8, light.slit)
    out.line(x + 11, y + 2, x + 17, y - 4, light.far)
    out.line(x + 11, y + 3, x + 18, y - 4, light.far)
  }
  for (let x = 0; x < w; x++) out.rect(x, ridge(x), 1, h - ridge(x), light.ridge)

  // Everything nearer is painted in its own colours first, then lit.
  const near = paintNear(l, cloak)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = near.get(x, y)
      if (c === undefined) continue
      const dx = (x - fire.x) / l.reach
      const dy = (y - fire.y + 4) / (l.reach * (y > ground ? 0.5 : 0.62))
      const strength = 4.7 * Math.exp(-1.25 * (dx * dx + dy * dy) ** 0.62) * light.fire + light.ambient
      const step = Math.floor(strength)
      const [r, g, b] = light.tint[Math.min(4, step + (dither(x, y, strength - step) ? 1 : 0))]
      const lit = (v: number, by: number) => Math.min(255, Math.round(v * by))
      out.px(x, y, (lit(c >> 16, r) << 16) | (lit((c >> 8) & 255, g) << 8) | lit(c & 255, b))
    }
  }
  return out
}

function paintNear(l: CampLayout, [G, g, hi]: [Color, Color, Color]): Raster {
  const { w, h, ground, fire } = l
  const a = raster(w, h)
  const rnd = mulberry32(23)
  const rise = (x: number) => ground - 10 + Math.round(3 * Math.sin(x / 23 + 2) + 2 * Math.sin(x / 9))
  for (let x = 0; x < w; x++) a.rect(x, rise(x), 1, 24, 0x41603c)

  const pine = ({ x, y, h: tall }: Pine) => {
    a.rect(x - 1, y - tall * 0.16, Math.max(2, tall / 22), tall * 0.18, 0x5a3e2b)
    const tiers = Math.max(3, Math.round(tall / 9))
    const deep = (tall * 1.25) / tiers
    for (let k = 0; k < tiers; k++) {
      const top = y - tall + (k * tall * 0.84) / tiers
      const wide = ((k + 1.4) * tall * 0.27) / tiers + 1
      for (let j = 0; j < deep; j++) {
        const half = wide * (j / deep) + 1
        for (let i = -half; i <= half; i++) a.px(x + i, top + j, i < -half * 0.2 !== x < fire.x ? 0x5c8648 : 0x3a5f37)
      }
    }
  }
  l.back.forEach((p) => pine({ ...p, y: Math.max(p.y, rise(p.x) + 3) })) // rooted in the rise, wherever it dips
  a.rect(0, ground, w, h - ground, 0x7d8f52)
  for (let i = 0; i < (w * (h - ground)) / 26; i++) {
    const x = rnd() * w
    const y = ground + 2 + rnd() * (h - ground)
    a.rect(x, y, 2 + rnd() * 3, 1, rnd() < 0.5 ? 0x93a562 : 0x6a7c46)
  }
  l.front.forEach(pine)
  // Trodden earth round the fire.
  for (let y = -9; y <= 9; y++) for (let x = -34; x <= 34; x++) if ((x * x) / 1100 + (y * y) / 75 + ((x * 7 + y * 13) & 3) * 0.04 < 1) a.px(fire.x + x, fire.y + y + 1, 0xa08257)

  if (l.tent !== undefined) {
    const x = l.tent
    const y = ground + 6
    a.poly([[x, y], [x + 26, y - 34], [x + 58, y]], 0xc9784a)
    a.poly([[x + 26, y - 34], [x + 58, y], [x + 72, y - 6], [x + 42, y - 37]], 0x8d4a35)
    a.poly([[x + 26, y - 27], [x + 17, y], [x + 36, y]], 0x2a1812)
    a.line(x, y, x - 6, y + 4, 0xe8dcc0)
    a.rect(x + 25, y - 37, 2, 4, 0xe8dcc0)
  }
  // The traveler, on a log by the fire.
  a.rect(l.sit - 3, fire.y - 4, 22, 5, 0x8a5a3c)
  a.rect(l.sit - 3, fire.y - 4, 22, 1, 0xb98055)
  a.rect(l.sit - 3, fire.y - 3, 3, 3, 0xd9b083)
  a.sprite(FRAMES.sit, l.sit, fire.y - FRAMES.sit.length + 1, { ...PAL, G, g, l: hi })

  if (l.map) paintMap(a, l.map)
  if (l.book) {
    const { x, y } = l.book
    a.poly([[x, y + 3], [x + 14, y], [x + 28, y + 3], [x + 28, y + 15], [x + 14, y + 12], [x, y + 15]], 0x7a2f35)
    a.poly([[x + 2, y + 2], [x + 14, y - 1], [x + 14, y + 11], [x + 2, y + 13]], 0xf1e6c6)
    a.poly([[x + 14, y - 1], [x + 26, y + 2], [x + 26, y + 13], [x + 14, y + 11]], 0xded0a4)
    for (let k = 0; k < 4; k++) {
      a.rect(x + 4, y + 4 + k * 2, 8, 1, 0x8f7a5a)
      a.rect(x + 17, y + 4 + k * 2, k % 2 ? 5 : 7, 1, 0x8f7a5a)
    }
    a.rect(x + 13, y - 1, 1, 13, 0xa89468)
  }
  if (l.pack) {
    // A pack with the cloak rolled on top.
    const { x, y } = l.pack
    a.rect(x, y + 2, 18, 14, 0x8a5a3c)
    a.rect(x + 1, y, 16, 5, 0xa87248)
    a.rect(x - 1, y - 4, 20, 4, hi)
    a.rect(x - 1, y - 2, 20, 1, g)
    for (const strap of [4, 12]) {
      a.rect(x + strap, y + 3, 2, 9, 0x5a3a22)
      a.rect(x + strap, y + 8, 2, 2, 0xe8c25a)
    }
  }
  if (l.post !== undefined) {
    a.rect(l.post, ground - 34, 5, 46, 0xa07a55)
    a.rect(l.post, ground - 34, 1, 46, 0xd0aa7c)
  }
  for (const [x, y] of [[-9, 1], [-6, 3], [-2, 4], [3, 4], [7, 3], [9, 1]]) a.rect(fire.x + x, fire.y + y, 3, 2, 0x9a94a0)
  a.line(fire.x - 6, fire.y + 2, fire.x + 6, fire.y - 2, 0x6b4a2a)
  a.line(fire.x - 6, fire.y - 2, fire.x + 6, fire.y + 2, 0x6b4a2a)
  return a
}

/** A map unrolled on the grass, seen at a slant. */
function paintMap(a: Raster, { x: left, y: top }: Spot) {
  const [w, h] = [54, 22]
  const slant = (j: number) => Math.round((h - j) * 0.45)
  const patch = (x: number, y: number, pw: number, ph: number, c: Color) => {
    for (let j = 0; j < ph; j++) a.rect(left + slant(y + j) + x, top + y + j, pw, 1, c)
  }
  patch(0, 0, w, h, 0xecdcae)
  const [meadow, wood, water, hills] = [0x6f9a4f, 0x3f6b3c, 0x5f94b0, 0x9a8a72]
  patch(4, 3, 16, 8, meadow)
  patch(20, 3, 10, 12, wood)
  patch(4, 11, 10, 8, water)
  patch(14, 11, 8, 8, meadow)
  patch(30, 3, 8, 7, hills)
  patch(22, 15, 14, 4, meadow)
  patch(38, 3, 12, 16, 0xd8c694)
  patch(30, 10, 8, 5, hills)
  for (const [x, y] of [[9, 16], [13, 14], [17, 12], [21, 10], [25, 9], [29, 8]]) patch(x, y, 2, 1, 0xc4362c)
  patch(33, 5, 3, 1, 0xc4362c)
  patch(34, 4, 1, 3, 0xc4362c)
  for (const x of [0, w - 3]) for (let j = -1; j <= h; j++) a.rect(left + slant(j) + x, top + j, 3, 1, j % 3 ? 0xd2bd84 : 0xb89f66)
}

export const FLAME: Record<string, Color> = { y: 0xffb84a, o: 0xf0702a, w: 0xfff0b0 }
export const FLAMES = [
  ['....y.....', '....yy....', '...yyy.y..', '..oyyy.yo.', '..oywyyyo.', '.ooywwyyoo', '.oywwwwyo.', '.oowwwwoo.', '..oowwoo..'],
  ['.....y....', '...yy.....', '...yyy....', '..yyyyy.o.', '..oywyyyo.', '.oyywwyoo.', '.oywwwwyo.', '.oowwwwoo.', '..oowwoo..'],
  ['...y......', '....y.y...', '...yy.yy..', '..oyyyyy..', '.oyywyyyo.', '.oyywwyyo.', '.oywwwwyo.', '.oowwwwoo.', '..oowwoo..'],
]

/** One thing that moves: an art pixel and its colour. */
type Dot = [x: number, y: number, color: Color]

/** The flames, sparks and fireflies at `t` seconds, as pixels to draw over the painted camp. */
export function campLife(l: CampLayout, sky: Sky, t: number): Dot[] {
  const dots: Dot[] = []
  const { fire } = l
  // Two rows shorter once it has burned down.
  const flame = FLAMES[Math.floor(t * 7) % FLAMES.length].slice(sky.deep > 0.5 ? 2 : 0)
  flame.forEach((row, j) => [...row].forEach((ch, i) => FLAME[ch] !== undefined && dots.push([fire.x - 5 + i, fire.y - flame.length + j, FLAME[ch]])))
  const rnd = mulberry32(31)
  const rise = l.kind === 'foot' ? 24 : l.reach * 0.55
  const sparks = l.sparks * (1 - 0.5 * sky.deep)
  for (let i = 0; i < l.sparks; i++) {
    const [lean, speed, phase] = [rnd() - 0.5, 0.1 + rnd() * 0.12, rnd()]
    const life = (t * speed + phase) % 1
    if (i < sparks) dots.push([Math.round(fire.x + lean * (8 + life * 34) + Math.sin(t + i) * life * 2), Math.round(fire.y - 12 - life * rise), life < 0.5 ? 0xffb84a : 0xc9602c])
  }
  const flies = l.flies * lightFor(sky).flies
  for (let i = 0; i < l.flies; i++) {
    const [x, y, phase] = [rnd() * l.w, l.horizon + 6 + rnd() * (l.h - l.horizon - 14), rnd() * 6.3]
    if (i < flies && Math.abs(x - fire.x) > 50 && Math.sin(t * 1.3 + phase) > -0.35) {
      dots.push([Math.round(x + Math.sin(t * 0.31 + phase) * 5), Math.round(y + Math.sin(t * 0.47 + phase * 2) * 3), 0xd9e67a])
    }
  }
  return dots
}
