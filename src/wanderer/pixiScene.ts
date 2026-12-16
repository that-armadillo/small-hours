import { Application, Container, Graphics } from 'pixi.js'
import { Biome, type PoiType, mulberry32 } from './generate'
import { type Palette, paletteById } from './cosmetics'
import { FRAMES, PAL } from './sprite'
import { CAMP_AFTER_MS, DAY_MS, STRIKE_MS, daylight, strikeAt, weatherAt } from './atmosphere'

// Side-scrolling journey scene. Pure presentation: it is told what to show and never touches saves.
// shortcut: all art is drawn in code from these specs; swap in pixel-art sprites later in Phase 3.

export type Mode = 'walk' | 'stroll' | 'rest'
export interface SceneState {
  biome: Biome
  mode: Mode
  arrived: boolean
  /** What stands at the destination; shown once the traveler arrives. */
  landmark?: PoiType
  /** Cosmetic traveler palette id. */
  palette?: string
  /** Hold still: no walking, no drifting, no flicker. */
  reduced?: boolean
}
export interface Scene {
  set(state: SceneState): void
  destroy(): void
}

const H = 300 // design height; everything scales from this
const W = 1200 // width of one repeating strip
const GROUND = 250
const SPEED = { walk: 60, stroll: 18, rest: 0 } // design units per second

type Kind = 'hills' | 'peaks' | 'trees' | 'bushes' | 'rocks' | 'flat'
interface Layer {
  kind: Kind
  color: number
  base: number
  /** Hill/peak height, or tree height. */
  amp: number
  /** Parallax factor: far layers move slowly. */
  speed: number
  /** Trees per strip, or light flecks per strip for flat layers. */
  count?: number
  fleck?: number
  /** Snow on peak tips. */
  snow?: boolean
  /** Ground scatter: flowers, mushrooms. */
  deco?: { colors: number[]; count: number; stem?: number }
}

const BIOMES: Record<number, Layer[]> = {
  [Biome.Grass]: [
    { kind: 'hills', color: 0x4b4a70, base: 175, amp: 35, speed: 0.08 },
    { kind: 'hills', color: 0x5d7f4d, base: 208, amp: 22, speed: 0.25 },
    { kind: 'bushes', color: 0x4f7a3f, base: 238, amp: 9, speed: 0.55, count: 10 },
    { kind: 'flat', color: 0x6f9a4f, base: GROUND, amp: 0, speed: 1, count: 40, fleck: 0x8cb565,
      deco: { colors: [0xf3ece0, 0xe8c25a, 0xd9708a], count: 26, stem: 0x3f6b3c } },
  ],
  [Biome.Forest]: [
    { kind: 'hills', color: 0x3e3d62, base: 175, amp: 30, speed: 0.08 },
    { kind: 'trees', color: 0x2b4d2c, base: 215, amp: 40, speed: 0.3, count: 34 },
    { kind: 'trees', color: 0x1f3a22, base: 240, amp: 70, speed: 0.6, count: 12 },
    { kind: 'bushes', color: 0x24472a, base: 246, amp: 8, speed: 0.8, count: 8 },
    { kind: 'flat', color: 0x3f6b3c, base: GROUND, amp: 0, speed: 1, count: 40, fleck: 0x5a8a4c,
      deco: { colors: [0xc9553f, 0xe8dcc0, 0x7a6ac0], count: 16, stem: 0x3f6b3c } },
  ],
  [Biome.Hills]: [
    { kind: 'peaks', color: 0x4b4a70, base: 175, amp: 80, speed: 0.08, snow: true },
    { kind: 'peaks', color: 0x6f6458, base: 212, amp: 55, speed: 0.25, snow: true },
    { kind: 'rocks', color: 0x6a6258, base: 244, amp: 11, speed: 0.7, count: 9, fleck: 0x8a8070 },
    { kind: 'flat', color: 0x8a7d6b, base: GROUND, amp: 0, speed: 1, count: 40, fleck: 0xa89a85,
      deco: { colors: [0x6a6258, 0xb0a28a], count: 14 } },
  ],
}

type SkyStops = [number, number, number, number]
const SKY_NIGHT: SkyStops = [0x0d0e20, 0x181b38, 0x26264a, 0x353158]
const SKY_DAWN: SkyStops = [0x24264d, 0x5c3d68, 0xb8667a, 0xf2b578]
const SKY_DAY: SkyStops = [0x4679b8, 0x6ba0d4, 0x9ec4e2, 0xdce2d6]
const SKY_DUSK: SkyStops = [0x1b1a2e, 0x3a2f55, 0x7a4f6e, 0xc98a6b]

const mix = (a: number, b: number, t: number) => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

export function skyStopsAt(now: number): SkyStops {
  const phase = (((now % DAY_MS) + DAY_MS) % DAY_MS) / DAY_MS
  const light = daylight(now)
  const twilight = 1 - Math.abs(2 * light - 1)
  const twilightPalette = phase < 0.5 ? SKY_DAWN : SKY_DUSK
  return [0, 1, 2, 3].map((i) => {
    const base = mix(SKY_NIGHT[i], SKY_DAY[i], light)
    return mix(base, twilightPalette[i], twilight)
  }) as SkyStops
}

const skyAt = (stops: SkyStops, t: number) => {
  const f = t * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(f))
  return mix(stops[i], stops[i + 1], f - i)
}

export function celestialArc(now: number, viewW: number) {
  const phase = (((now % DAY_MS) + DAY_MS) % DAY_MS) / DAY_MS
  const sunAngle = (phase - 0.25) * Math.PI * 2
  const moonAngle = sunAngle + Math.PI
  return {
    sunX: viewW * (0.5 - 0.36 * Math.cos(sunAngle)),
    sunY: GROUND - 40 - 170 * Math.sin(sunAngle),
    sunVis: Math.max(0, Math.sin(sunAngle)),
    moonX: viewW * (0.5 - 0.36 * Math.cos(moonAngle)),
    moonY: GROUND - 40 - 170 * Math.sin(moonAngle),
    moonVis: Math.max(0, Math.sin(moonAngle)),
  }
}

/** One seamless strip: every wave completes whole cycles in W, so copies tile without a seam. */
function drawStrip(g: Graphics, l: Layer, seed: number) {
  const rnd = mulberry32(seed)
  const tri = (t: number) => 1 - Math.abs(2 * (t - Math.floor(t)) - 1)
  if (l.kind === 'hills' || l.kind === 'peaks') {
    const [k1, k2] = l.kind === 'hills' ? [3, 7] : [5, 11]
    const p = rnd()
    for (let x = 0; x < W; x += 4) {
      const t = x / W
      const wave = l.kind === 'hills'
        ? 0.5 + 0.35 * Math.sin((t * k1 + p) * Math.PI * 2) + 0.15 * Math.sin(t * k2 * Math.PI * 2)
        : 0.7 * tri(t * k1 + p) + 0.3 * tri(t * k2)
      g.rect(x, l.base - l.amp * wave, 4, H)
    }
    g.fill(l.color)
    if (l.snow) {
      const p2 = p
      for (let x = 0; x < W; x += 4) {
        const t = x / W
        const wave = 0.7 * tri(t * 5 + p2) + 0.3 * tri(t * 11)
        if (wave > 0.78) g.rect(x, l.base - l.amp * wave, 4, 4 + (wave - 0.78) * 110)
      }
      g.fill(0xe8ecf4)
    }
  } else if (l.kind === 'trees') {
    g.rect(0, l.base, W, H).fill(l.color)
    for (let i = 0; i < (l.count ?? 0); i++) {
      const cx = 20 + rnd() * (W - 40)
      const h = l.amp * (0.7 + rnd() * 0.5)
      const row = h / 6
      for (let r = 0; r < 6; r++) g.rect(cx - ((r + 1) * h) / 12, l.base - h + r * row, ((r + 1) * h) / 6, row + 1)
      g.fill(l.color)
    }
  } else if (l.kind === 'bushes' || l.kind === 'rocks') {
    g.rect(0, l.base, W, H).fill(l.color)
    // Stepped mounds read as round at this resolution; rocks are flatter and get a light top edge.
    const tiers = l.kind === 'bushes' ? [0.55, 0.85, 1] : [0.4, 0.75, 1]
    const rocks: { cx: number; r: number; topY: number }[] = []
    for (let i = 0; i < (l.count ?? 0); i++) {
      const cx = rnd() * W
      const r = l.amp * (0.7 + rnd() * 0.7)
      const th = (l.kind === 'bushes' ? r : r * 0.6) / tiers.length
      tiers.forEach((w, k) => g.rect(cx - r * w, l.base - (k + 1) * th, 2 * r * w, th + 1))
      if (l.kind === 'rocks') rocks.push({ cx, r, topY: l.base - r * 0.6 })
    }
    g.fill(l.color)
    if (l.kind === 'rocks') {
      for (const { cx, r, topY } of rocks) g.rect(cx - r * 0.35, topY + 1, Math.max(4, r * 0.7), 2)
      g.fill(l.fleck ?? l.color)
    }
  } else {
    g.rect(0, l.base, W, H).fill(l.color)
    for (let i = 0; i < (l.count ?? 0); i++) g.rect(rnd() * W, l.base + 4 + rnd() * 30, 6, 2)
    g.fill(l.fleck ?? l.color)
    const d = l.deco
    for (let i = 0; i < (d?.count ?? 0); i++) {
      const x = rnd() * W
      const y = l.base + 6 + rnd() * 34
      if (d?.stem !== undefined) g.rect(x, y, 1, 3).fill(d.stem) // stem
      g.rect(x - 1, y - 2, 3, 2).fill(d!.colors[i % d!.colors.length])
    }
  }
}

function buildSet(layers: Layer[], seed: number) {
  const c = new Container()
  const parts = layers.map((l, i) => {
    const strip = new Container()
    for (let k = 0; k < 3; k++) {
      const g = new Graphics()
      drawStrip(g, l, seed + i * 101)
      g.x = k * W
      strip.addChild(g)
    }
    c.addChild(strip)
    return { strip, speed: l.speed }
  })
  return { c, parts, alpha: 0 }
}

// Pixel-art traveler: each frame is a char map, anchored at its feet. Front-facing, pack peeking out on the left.
const PX = 1.5
const WALK = ['a', 'p1', 'b', 'p2']

function buildFrame(rows: string[], pal: Record<string, number>) {
  const g = new Graphics()
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/(.)\1*/g)) {
      const color = pal[m[1]]
      if (color !== undefined) g.rect(m.index! * PX, (y - rows.length) * PX, m[0].length * PX, PX).fill(color)
    }
  })
  g.x = -8 * PX
  return g
}

function buildTraveler() {
  const c = new Container()
  let frames: Record<string, Graphics> = {}
  let current = 'idle'
  /** Shows exactly one frame. */
  const show = (name: string) => {
    current = name
    for (const [k, f] of Object.entries(frames)) f.visible = k === name
  }
  // Cosmetic only: swaps the cloak shades and redraws the frames.
  const paint = ({ cloak: [G, g, l] }: Palette) => {
    for (const f of c.removeChildren()) f.destroy()
    const pal = { ...PAL, G, g, l }
    frames = Object.fromEntries(Object.entries(FRAMES).map(([k, rows]) => [k, buildFrame(rows, pal)]))
    for (const f of Object.values(frames)) c.addChild(f)
    show(current)
  }
  paint(paletteById())
  return { c, show, paint }
}

function buildTent() {
  const g = new Graphics()
  g.poly([0, 0, 18, -26, 36, 0]).fill(0xc9784a)
  g.poly([18, -15, 11, 0, 25, 0]).fill(0x3a2418)
  return g
}

// Landmarks are drawn standing on y = 0, centred on x = 0. Each is a handful of rects.
const STONE = 0x6f6a7a
const DARK = 0x2a2438
const LIT = 0xf2b880
interface LandmarkView {
  type: PoiType
  g: Container
  update?: (t: number, dark: number, reduced: boolean) => void
}

function buildLandmark(type: PoiType): Omit<LandmarkView, 'type'> {
  const c = new Container()
  const g = new Graphics()
  c.addChild(g)
  const r = (x: number, y: number, w: number, h: number, col: number) => g.rect(x, y, w, h).fill(col)

  const addWindowGlow = (windows: [number, number, number, number][]) => {
    const halo = new Graphics()
    halo.blendMode = 'add'
    const lit = new Graphics()
    for (const [x, y, w, h] of windows) {
      lit.rect(x, y, w, h).fill(LIT)
      const cx = x + w / 2
      const cy = y + h / 2
      halo.circle(cx, cy, 13).fill({ color: 0xffa848, alpha: 0.25 })
      halo.circle(cx, cy, 7).fill({ color: 0xffa848, alpha: 0.35 })
    }
    c.addChild(halo, lit)
    return (t: number, dark: number, reduced: boolean) => {
      const flick = reduced ? 1 : 0.86 + 0.14 * Math.sin(t * 9.5) * Math.sin(t * 5.7)
      lit.alpha = 0.78 + 0.22 * flick
      halo.alpha = (0.1 + 0.28 * dark) * flick
    }
  }

  switch (type) {
    case 'watchtower':
      r(-8, -46, 16, 46, STONE); r(-11, -54, 22, 8, STONE); r(-11, -57, 5, 3, STONE); r(6, -57, 5, 3, STONE)
      r(0, -70, 1, 14, DARK); r(1, -70, 9, 5, 0xb0413e)
      return { g: c, update: addWindowGlow([[-2, -34, 4, 7]]) }
    case 'ruins':
      r(-26, -28, 7, 28, STONE); r(-8, -40, 7, 40, STONE); r(-9, -42, 4, 2, STONE)
      r(10, -16, 7, 16, STONE); r(22, -8, 10, 8, STONE); r(-27, -33, 30, 5, STONE)
      break
    case 'village': {
      const wins: [number, number, number, number][] = []
      for (const [x, w, h] of [[-34, 22, 18], [-6, 26, 24], [26, 20, 16]]) {
        r(x, -h, w, h, 0x8a6a4c)
        g.poly([x - 3, -h, x + w / 2, -h - 12, x + w + 3, -h]).fill(0xb0413e)
        wins.push([x + w / 2 - 2, -h + 5, 4, 5])
      }
      return { g: c, update: addWindowGlow(wins) }
    }
    case 'campsite': {
      for (const x of [-22, 6]) {
        g.poly([x, 0, x + 17, -26, x + 34, 0]).fill(x < 0 ? 0xc9784a : 0x7a8a5a)
        g.poly([x + 17, -14, x + 11, 0, x + 23, 0]).fill(0x3a2418)
      }
      r(-4, -4, 8, 4, 0x5a3e2b)
      const halo = new Graphics()
      halo.circle(0, -7, 16).fill({ color: 0xffa040, alpha: 0.25 }).circle(0, -7, 9).fill({ color: 0xffa040, alpha: 0.25 })
      halo.blendMode = 'add'
      const fire = new Graphics().rect(-2, -5, 4, 5).fill(0xff8a30).rect(-1, -7, 2, 3).fill(0xffd070)
      fire.y = -4
      c.addChild(halo, fire)
      return {
        g: c,
        update: (t, dark, reduced) => {
          const flick = reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 12) * Math.sin(t * 6.8)
          fire.scale.y = flick
          halo.alpha = (0.14 + 0.3 * dark) * flick
        },
      }
    }
    case 'clearing':
      r(-22, -4, 44, 4, 0xcfd8a0) // a pale patch of sunlit grass
      r(-6, -12, 12, 12, 0x8a5a3c); r(-6, -14, 12, 3, 0xc9a070)
      for (const x of [-18, -12, 11, 17]) { r(x, -7, 1, 7, 0x3f6b3c); r(x - 1, -9, 3, 3, 0xe8c25a) }
      break
    case 'shrine':
      r(-14, -40, 4, 40, 0xb0413e); r(10, -40, 4, 40, 0xb0413e); r(-20, -46, 40, 5, 0xb0413e); r(-16, -36, 32, 3, 0xb0413e)
      r(-3, -22, 6, 6, 0xf3ece0); r(-5, -4, 10, 4, STONE)
      break
    case 'ancient-tree':
      r(-9, -64, 18, 64, 0x5a3e2b); r(-18, -6, 36, 6, 0x5a3e2b)
      r(-34, -92, 68, 18, 0x2b4d2c); r(-26, -108, 52, 18, 0x3f6b3c); r(-14, -118, 28, 12, 0x4f7a3f); r(-30, -76, 60, 14, 0x24472a)
      break
    case 'cave':
      r(-34, -12, 68, 12, 0x6a6258); r(-26, -24, 52, 12, 0x6a6258); r(-16, -34, 32, 10, 0x7a7266)
      r(-9, -22, 18, 22, 0x120f1a); r(-6, -26, 12, 4, 0x120f1a)
      break
    case 'overlook':
      r(-30, -6, 60, 6, 0x8a7d6b); r(-30, -22, 3, 16, 0x5a3e2b); r(27, -22, 3, 16, 0x5a3e2b)
      r(-30, -22, 60, 2, 0x5a3e2b); r(-6, -34, 2, 28, 0x5a3e2b); r(-4, -34, 14, 7, 0xc9a070)
      break
    case 'windmill': {
      r(-10, -26, 20, 26, 0x8a6a4c); g.poly([-13, -26, 0, -40, 13, -26]).fill(0xb0413e); r(-3, -12, 6, 12, DARK)
      const sails = new Graphics()
      sails.poly([-3, -1, -27, -25, -23, -28, 0, -4]).fill(0xe8dcc0).poly([3, 1, 27, 25, 23, 28, 0, 4]).fill(0xe8dcc0)
      sails.poly([3, -1, 27, -25, 23, -28, 0, -4]).fill(0xd6c8a6).poly([-3, 1, -27, 25, -23, 28, 0, 4]).fill(0xd6c8a6)
      sails.circle(0, 0, 2.5).fill(DARK)
      sails.y = -30
      c.addChild(sails)
      return {
        g: c,
        update: (t, _dark, reduced) => {
          if (!reduced) sails.rotation = t * 0.45
        },
      }
    }
    case 'orchard':
      for (const x of [-26, 0, 26]) { r(x - 1, -10, 3, 10, 0x5a3e2b); r(x - 9, -28, 18, 18, 0x3f6b3c); r(x - 5, -20, 3, 3, 0xd0453e); r(x + 2, -24, 3, 3, 0xd0453e) }
      break
    case 'hermitage':
      r(-14, -20, 28, 20, 0x6a4e38); g.poly([-18, -20, 0, -34, 18, -20]).fill(0x3f5a3a); r(-3, -12, 6, 12, DARK)
      r(6, -16, 5, 5, LIT); r(8, -38, 4, 10, STONE)
      break
    case 'pond':
      r(-30, -3, 60, 3, 0x3b5f86); r(-22, -6, 44, 3, 0x4a78a6); r(8, -7, 7, 2, 0x6fae6a)
      for (const x of [-26, -21, 24]) r(x, -15, 1, 12, 0x3f6b3c)
      break
    case 'standing-stones':
      r(-24, -30, 8, 30, STONE); r(-4, -40, 9, 40, STONE); r(16, -26, 8, 26, STONE); r(-1, -28, 2, 9, 0x8ad0e0)
      break
    case 'hot-spring': {
      r(-30, -4, 60, 4, 0x6a6258); r(-24, -7, 48, 4, 0x7ac0c8)
      const wisps = [-12, -4, 6].map((bx, i) => {
        const wg = new Graphics().rect(-1.5, -5, 3, 10).fill(0xe8e4f0)
        c.addChild(wg)
        return { bx, phase: i / 3, wg }
      })
      return {
        g: c,
        update: (t, _dark, reduced) => {
          for (const w of wisps) {
            const p = ((reduced ? 0.35 : t * 0.25) + w.phase) % 1
            w.wg.x = w.bx + Math.sin(p * Math.PI * 2 + w.phase * 6) * 2
            w.wg.y = -10 - p * 16
            w.wg.alpha = Math.sin(p * Math.PI) * 0.55
          }
        },
      }
    }
    case 'inn':
      r(-22, -30, 44, 30, 0x8a6a4c); g.poly([-26, -30, 0, -46, 26, -30]).fill(0x6a3a2e); r(10, -54, 6, 14, STONE)
      r(-4, -14, 8, 14, DARK)
      r(24, -26, 2, 14, 0x5a3e2b); r(26, -24, 10, 7, 0xc9a070) // hanging sign
      return { g: c, update: addWindowGlow([[-16, -24, 6, 6], [10, -24, 6, 6]]) }
    case 'well':
      r(-14, -14, 28, 14, STONE); r(-16, -16, 32, 3, 0x7a7266); r(-12, -38, 3, 22, 0x5a3e2b); r(9, -38, 3, 22, 0x5a3e2b)
      g.poly([-18, -36, 0, -48, 18, -36]).fill(0xb0413e); r(-1, -34, 2, 12, 0xc9a070); r(-3, -22, 6, 5, 0x6a4e38)
      break
    case 'mushroom-ring':
      for (const [x, s] of [[-26, 1], [-14, 0.8], [0, 1.2], [14, 0.8], [26, 1]]) {
        r(x - 1, -6 * s, 3, 6 * s, 0xe8dcc0); r(x - 4 * s, -10 * s, 9 * s, 4 * s, 0xd0453e); r(x - 1, -9 * s, 2, 1, 0xf3ece0)
      }
      break
    case 'lodge':
      r(-26, -22, 52, 22, 0x6a4e38)
      for (const y of [-18, -12, -6]) r(-26, y, 52, 1, 0x4a3426) // log lines
      g.poly([-30, -22, 0, -40, 30, -22]).fill(0x3f5a3a); r(-4, -14, 8, 14, DARK)
      for (const x of [30, 36]) r(x, -8, 5, 8, 0x8a5a3c)
      return { g: c, update: addWindowGlow([[12, -16, 6, 5]]) }
    case 'waterfall': {
      r(-30, -60, 20, 60, 0x6a6258); r(10, -60, 20, 60, 0x6a6258); r(-10, -60, 20, 4, 0x7a7266)
      r(-8, -56, 16, 52, 0x8ac4e0); r(-4, -56, 3, 52, 0xd8eef6); r(-24, -4, 48, 4, 0x4a78a6)
      const shimmer = new Graphics()
      c.addChild(shimmer)
      let lastDraw = -1
      const cols = [-6, -2, 2, 5, -4]
      return {
        g: c,
        update: (t, _dark, reduced) => {
          if (reduced && lastDraw === 0) return
          shimmer.clear()
          const shift = reduced ? 0 : t * 34
          for (let i = 0; i < cols.length; i++) {
            const y = -56 + ((shift + i * 11) % 44)
            shimmer.rect(cols[i], y, 2, 6).fill({ color: 0xe8f6ff, alpha: 0.65 })
          }
          const bob = reduced ? 0 : Math.sin(t * 2.4) * 1.5
          shimmer.rect(-12, -9 + bob, 4, 3).fill({ color: 0xe8e4f0, alpha: 0.75 })
          shimmer.rect(8, -9 - bob, 4, 3).fill({ color: 0xe8e4f0, alpha: 0.75 })
          lastDraw = reduced ? 0 : t
        },
      }
    }
    case 'shepherd-hut':
      r(-14, -20, 28, 16, 0xe8dcc0); g.poly([-17, -20, 0, -30, 17, -20]).fill(0x5a5a6a); r(-3, -14, 6, 10, DARK)
      for (const x of [-12, 10]) r(x, -4, 3, 4, 0x3a2418) // wheels
      for (const x of [22, 32]) { r(x, -8, 8, 5, 0xf3ece0); r(x + 6, -9, 3, 3, 0x2a2438) }
      break
  }
  return { g: c }
}

export async function createScene(host: HTMLElement): Promise<Scene> {
  const app = new Application()
  await app.init({
    resizeTo: host,
    background: SKY_NIGHT[0],
    antialias: false,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  })
  app.ticker.maxFPS = 30
  const canvas = app.canvas
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity 1.5s'
  const onContextLost = (e: Event) => {
    e.preventDefault()
    canvas.style.opacity = '0'
  }
  const onContextRestored = () => {
    canvas.style.opacity = '1'
  }
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)
  try {
    host.appendChild(canvas)
  } catch (e) {
    canvas.removeEventListener('webglcontextlost', onContextLost)
    canvas.removeEventListener('webglcontextrestored', onContextRestored)
    app.destroy(true, { children: true })
    throw e
  }
  requestAnimationFrame(() => (canvas.style.opacity = '1'))

  const root = new Container()
  app.stage.addChild(root)

  const sky = new Graphics()
  const bands = 24
  const drawSky = (stops: SkyStops) => {
    sky.clear()
    for (let i = 0; i < bands; i++) sky.rect(-W, (i * H) / bands, W * 5, H / bands + 1).fill(skyAt(stops, (i / bands) * 0.85))
  }
  drawSky(skyStopsAt(Date.now()))
  root.addChild(sky)

  const sets = Object.entries(BIOMES).map(([biome, layers]) => ({ biome: Number(biome), ...buildSet(layers, 7 + Number(biome)) }))
  for (const s of sets) root.addChild(s.c)

  // Sky furniture sits behind the landscape layers; the lighting overlay and weather sit in front.
  const rnd = mulberry32(99)
  const stars = new Graphics()
  for (let i = 0; i < 60; i++) stars.rect(rnd() * W, rnd() * 150, 1.5, 1.5)
  stars.fill(0xf3ece0)
  const sun = new Graphics()
  sun.circle(0, 0, 28).fill({ color: 0xffffff, alpha: 0.08 })
    .circle(0, 0, 18).fill({ color: 0xffffff, alpha: 0.18 })
    .circle(0, 0, 10).fill({ color: 0xffffff, alpha: 0.95 })
  const p1x = 9.675, p1y = 5.234, p2x = -2.315, p2y = -10.754
  const a1 = Math.atan2(p1y, p1x), a2 = Math.atan2(p2y, p2x)
  const b1 = Math.atan2(p1y + 3, p1x - 4), b2 = Math.atan2(p2y + 3, p2x - 4)
  const moon = new Graphics().arc(0, 0, 11, a1, a2, false).arc(4, -3, 10, b2, b1, true).closePath().fill(0xf3ece0)
  moon.y = 48
  root.addChildAt(stars, 1)
  root.addChildAt(sun, 2)
  root.addChildAt(moon, 3)

  const clouds = new Graphics()
  for (let i = 0; i < 7; i++) {
    const cx = (i * W) / 7 + rnd() * 60
    const cy = 30 + rnd() * 70
    const w = 90 + rnd() * 50
    for (const dx of [0, W]) clouds.rect(cx + dx, cy, w, 12).rect(cx + dx + 14, cy - 8, 50, 10) // second copy keeps the drift seamless
  }
  clouds.fill(0xe8e4f0)
  root.addChildAt(clouds, 4)

  const birds = new Graphics()
  root.addChildAt(birds, 5)

  const mist = new Graphics()
  for (let i = 0; i < 8; i++) {
    const y0 = 140 + i * 20
    mist.rect(-W, y0, W * 5, 20).fill({ color: 0xdfe3ee, alpha: 0.15 + (i / 7) * 0.85 })
  }
  root.addChildAt(mist, root.children.length)

  const landmarks: LandmarkView[] = ([
    'watchtower', 'ruins', 'village', 'campsite', 'windmill', 'orchard', 'clearing', 'shrine', 'ancient-tree',
    'hermitage', 'pond', 'cave', 'overlook', 'standing-stones', 'hot-spring',
    'inn', 'well', 'mushroom-ring', 'lodge', 'waterfall', 'shepherd-hut',
  ] satisfies PoiType[]).map((type) => {
    const built = buildLandmark(type)
    built.g.y = GROUND + 4
    built.g.alpha = 0
    return { type, ...built }
  })
  const tent = buildTent()
  tent.y = GROUND + 4
  tent.alpha = 0
  const traveler = buildTraveler()
  traveler.c.y = GROUND + 4
  const leaves = new Graphics()
  const fireflies = new Graphics()
  fireflies.blendMode = 'add'
  root.addChild(...landmarks.map((l) => l.g), tent, traveler.c, leaves, fireflies)

  const overlay = new Graphics().rect(-W, 0, W * 5, H).fill(0xffffff)
  const glow = new Graphics()
  for (const r of [46, 34, 22, 12]) glow.circle(0, 0, r).fill({ color: 0xffa040, alpha: 0.3 }) // stacked rings fake a soft falloff
  glow.blendMode = 'add'
  const flame = new Graphics().rect(-3, -7, 6, 7).fill(0xff8a30).rect(-1.5, -11, 3, 5).fill(0xffd070)
  const rain = new Graphics()
  const snow = new Graphics()
  const flash = new Graphics().rect(-W, 0, W * 5, H).fill(0xe8eeff)
  flash.alpha = 0
  const drops = Array.from({ length: 90 }, () => ({ x: rnd(), y: rnd(), v: 0.8 + rnd() * 0.6 }))
  const fireflyList = Array.from({ length: 14 }, () => ({
    x: rnd(),
    y: 185 + rnd() * 62,
    phase: rnd() * Math.PI * 2,
    vx: (rnd() - 0.5) * 0.015,
    vy: 0.6 + rnd() * 0.8,
    pulse: 1.5 + rnd() * 2,
  }))
  const leafList = Array.from({ length: 10 }, (_, i) => ({
    x: rnd(),
    y: rnd(),
    phase: rnd() * Math.PI * 2,
    vy: 0.06 + rnd() * 0.05,
    color: [0x5a8a4c, 0x8a9a48, 0xc98a4a, 0xa8603a][i % 4],
  }))
  const birdList = Array.from({ length: 5 }, () => ({
    x: rnd(),
    y: 36 + rnd() * 72,
    speed: 0.022 + rnd() * 0.012,
    phase: rnd() * Math.PI * 2,
  }))
  root.addChild(overlay, glow, flame, rain, snow, flash)

  let state: SceneState = { biome: Biome.Grass, mode: 'stroll', arrived: false }
  let snap = true
  let offset = 0
  let speed = 0
  let t = 0
  let animT = 0
  let drift = 0
  let rainDrawn = false
  let snowDrawn = false
  let firefliesDrawn = false
  let leavesDrawn = false
  let birdsDrawn = false
  let lastSkyLight = -1
  let lastSkyPhase = -1
  let cheerUntil = 0
  let wasArrived = false
  let restSince = 0
  let camp = 0
  let cloud = 0
  let rainAmt = 0
  let mistAmt = 0
  let snowAmt = 0
  let stormAmt = 0
  let fireflyAmt = 0
  let leafAmt = 0
  let birdAmt = 0
  let flashAmt = 0
  let lastStrike = Date.now()

  const layout = () => {
    const s = app.screen.height / H
    const viewW = app.screen.width / s
    root.scale.set(s)
    traveler.c.x = viewW < 220 ? Math.max(28, viewW * 0.25) : Math.max(60, viewW * 0.4)
    const landmarkX = Math.min(traveler.c.x + 100, viewW - 36)
    for (const l of landmarks) l.g.x = landmarkX
    tent.x = Math.min(traveler.c.x + 40, viewW - 40)
    flame.x = glow.x = Math.min(traveler.c.x + 26, viewW - 20)
    flame.y = GROUND + 4
    glow.y = GROUND - 6
  }
  layout()
  app.renderer.on('resize', layout)

  app.ticker.add(({ deltaMS }) => {
    const dt = deltaMS / 1000
    const ease = Math.min(1, dt * 2)
    t += dt
    speed += ((state.reduced ? 0 : SPEED[state.mode]) - speed) * ease
    offset += speed * dt
    const want = BIOMES[state.biome] ? state.biome : Biome.Grass
    for (const s of sets) {
      s.alpha = snap ? (s.biome === want ? 1 : 0) : s.alpha + ((s.biome === want ? 1 : 0) - s.alpha) * Math.min(1, dt * 1.5)
      s.c.alpha = s.alpha
      s.c.visible = s.alpha > 0.01
      for (const p of s.parts) p.strip.x = -((offset * p.speed) % W)
    }
    snap = false
    for (const l of landmarks) l.g.alpha += ((state.arrived && state.landmark === l.type ? 1 : 0) - l.g.alpha) * Math.min(1, dt)
    // Moving figure bobs and swings its legs; a resting one sits down with its legs stretched out in front.
    const resting = state.mode === 'rest'
    if (resting && !restSince) restSince = performance.now()
    if (!resting) restSince = 0
    const camping = resting && performance.now() - restSince > CAMP_AFTER_MS
    camp += ((camping ? 1 : 0) - camp) * Math.min(1, dt * (camping ? 0.8 : 4)) // pack up quickly, settle in slowly
    tent.alpha = camp
    const moving = !state.reduced && !resting
    if (state.arrived && !wasArrived) cheerUntil = t + 2.5
    wasArrived = state.arrived
    const stepping = moving && speed > 4
    const step = Math.floor(t * (state.mode === 'walk' ? 5 : 2.5)) % 4
    traveler.show(resting ? 'sit' : t < cheerUntil ? 'cheer' : stepping ? WALK[step] : 'idle')
    traveler.c.y = GROUND + 4 - (stepping && step % 2 ? PX : 0) // body rises on the passing frames

    // Atmosphere: slow wall-clock sky, eased so weather and light never pop.
    const now = Date.now()
    const phase = (((now % DAY_MS) + DAY_MS) % DAY_MS) / DAY_MS
    const light = daylight(now)
    const dark = 1 - light
    const twilight = 1 - Math.abs(2 * light - 1)
    if (Math.abs(light - lastSkyLight) > 0.004 || Math.abs(phase - lastSkyPhase) > 0.002) {
      drawSky(skyStopsAt(now))
      lastSkyLight = light
      lastSkyPhase = phase
    }
    const weather = weatherAt(now, state.biome)
    const ease2 = Math.min(1, dt * 0.3)
    cloud += ((weather === 'clear' ? 0.15 : weather === 'mist' ? 0.4 : 1) - cloud) * ease2
    rainAmt += ((weather === 'rain' || weather === 'storm' ? 1 : 0) - rainAmt) * ease2
    snowAmt += ((weather === 'snow' ? 1 : 0) - snowAmt) * ease2
    stormAmt += ((weather === 'storm' ? 1 : 0) - stormAmt) * ease2
    mistAmt += ((weather === 'mist' ? 1 : 0) - mistAmt) * ease2
    // Reduced motion freezes the drifting layers (clouds, rain, snow, landmarks) where they are; weather still shows.
    if (!state.reduced) {
      drift += dt
      animT += dt
    }
    for (const l of landmarks) {
      if (l.g.alpha > 0.01) l.update?.(animT, dark, !!state.reduced)
    }
    const viewW = app.screen.width / root.scale.x
    const arc = celestialArc(now, viewW)
    const night = Math.max(0, dark - 0.3) / 0.7
    stars.alpha = night * (1 - cloud * 0.85)
    sun.x = arc.sunX
    sun.y = arc.sunY
    sun.alpha = Math.min(1, arc.sunVis * 1.4) * (1 - cloud * 0.75) * (1 - rainAmt * 0.5)
    sun.tint = mix(0xff9e5c, 0xfff4d4, Math.min(1, arc.sunVis * 1.3))
    moon.x = arc.moonX
    moon.y = arc.moonY
    moon.alpha = night * Math.min(1, arc.moonVis * 1.4) * (1 - cloud * 0.85)
    clouds.alpha = cloud * 0.55
    clouds.x = -((offset * 0.04 + drift * 3) % W)
    mist.alpha = mistAmt * 0.35
    overlay.tint = mix(phase < 0.5 ? 0xffb078 : 0xff8a50, 0x0a1030, dark)
    overlay.alpha = 0.42 * dark + 0.08 * twilight + 0.08 * cloud + 0.1 * rainAmt + 0.1 * stormAmt
    // Ambient biome particles: fireflies at night in Grass/Forest, falling leaves in Forest, distant birds in clear daylight.
    const fireflyTarget = want === Biome.Grass || want === Biome.Forest ? night * (1 - rainAmt) * (1 - snowAmt) : 0
    const leafTarget = want === Biome.Forest ? 1 - snowAmt : 0
    const birdTarget = weather === 'clear' ? Math.max(0, (light - 0.35) / 0.65) : 0
    fireflyAmt += (fireflyTarget - fireflyAmt) * ease2
    leafAmt += (leafTarget - leafAmt) * ease2
    birdAmt += (birdTarget - birdAmt) * ease2
    if (state.reduced) {
      fireflies.visible = leaves.visible = birds.visible = false
      if (firefliesDrawn) { fireflies.clear(); firefliesDrawn = false }
      if (leavesDrawn) { leaves.clear(); leavesDrawn = false }
      if (birdsDrawn) { birds.clear(); birdsDrawn = false }
    } else {
      fireflies.visible = leaves.visible = birds.visible = true
      if (fireflyAmt > 0.02) {
        fireflies.clear()
        for (const f of fireflyList) {
          const x = (((f.x + drift * f.vx) % 1) + 1) % 1 * viewW
          const y = f.y + Math.sin(drift * f.vy + f.phase) * 7
          const a = fireflyAmt * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(drift * f.pulse + f.phase)))
          fireflies.circle(x, y, 4).fill({ color: 0xe8f080, alpha: 0.25 * a })
          fireflies.rect(x - 0.75, y - 0.75, 1.5, 1.5).fill({ color: 0xe8f080, alpha: a })
        }
        firefliesDrawn = true
      } else if (firefliesDrawn) {
        fireflies.clear()
        firefliesDrawn = false
      }
      if (leafAmt > 0.02) {
        leaves.clear()
        for (const l of leafList) {
          const x = l.x * viewW + Math.sin(drift * 1.4 + l.phase) * 14
          const y = ((l.y + drift * l.vy) % 1) * (GROUND + 6)
          leaves.rect(x, y, 3, 2).fill({ color: l.color, alpha: 0.75 * leafAmt })
        }
        leavesDrawn = true
      } else if (leavesDrawn) {
        leaves.clear()
        leavesDrawn = false
      }
      if (birdAmt > 0.02) {
        birds.clear()
        for (const b of birdList) {
          const x = -20 + (((b.x + drift * b.speed) % 1) * (viewW + 40))
          const wing = Math.sin(drift * 4.5 + b.phase) * 2
          birds.moveTo(x - 3, b.y - wing).lineTo(x, b.y).lineTo(x + 3, b.y - wing)
        }
        birds.stroke({ width: 1, color: 0x2a2d45, alpha: 0.55 * birdAmt })
        birdsDrawn = true
      } else if (birdsDrawn) {
        birds.clear()
        birdsDrawn = false
      }
    }
    // Fire glows brighter as it gets darker; it flickers unless motion is reduced.
    const flick = state.reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.3)
    flame.visible = camp > 0.05
    flame.alpha = camp
    flame.scale.y = flick
    glow.alpha = camp * (0.15 + 0.35 * dark) * flick
    if (rainAmt > 0.02) {
      rain.clear()
      const w = app.screen.width / root.scale.x
      for (const d of drops) {
        const x = d.x * w
        const y = ((d.y + drift * d.v * 1.5) % 1) * H
        rain.moveTo(x, y).lineTo(x - 2, y + 8)
      }
      rain.stroke({ width: 1, color: 0xaac4e0, alpha: 0.55 * rainAmt })
      rainDrawn = true
    } else if (rainDrawn) {
      rain.clear()
      rainDrawn = false
    }
    if (snowAmt > 0.02) {
      snow.clear()
      const w = app.screen.width / root.scale.x
      for (const d of drops) {
        const x = d.x * w + Math.sin(drift * 0.8 + d.y * 20) * 6
        const y = ((d.y + drift * d.v * 0.12) % 1) * H
        snow.circle(x, y, d.v > 1.1 ? 1.6 : 1)
      }
      snow.fill({ color: 0xf4f8ff, alpha: 0.8 * snowAmt })
      snowDrawn = true
    } else if (snowDrawn) {
      snow.clear()
      snowDrawn = false
    }
    // Lightning: the same wall-clock strikes the sound uses. Skipped when motion is reduced, since flashes are the harshest motion here.
    const hit = strikeAt(now)
    if (hit !== undefined && hit <= now && hit > lastStrike && now - hit < STRIKE_MS) {
      lastStrike = hit
      if (weather === 'storm' && !state.reduced) flashAmt = 0.6
    }
    flashAmt = Math.max(0, flashAmt - dt * 2.5)
    flash.alpha = flashAmt
  })

  const onVisibility = () => (document.hidden ? app.ticker.stop() : app.ticker.start())
  document.addEventListener('visibilitychange', onVisibility)

  return {
    set: (s) => {
      if (s.palette !== state.palette) traveler.paint(paletteById(s.palette))
      state = s
    },
    destroy: () => {
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      app.destroy(true, { children: true })
    },
  }
}
