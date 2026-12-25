import { Application, CanvasSource, Container, Graphics, GraphicsContext, Sprite, Texture } from 'pixi.js'
import { Biome, type PoiType, hash, mulberry32 } from './generate'
import { FLAME, FLAMES } from './camp'
import { type Palette, paletteById } from './cosmetics'
import { mix } from './raster'
import { FRAMES, PAL } from './sprite'
import { PX, advance, newGait, stoppingDistance, walkFrame } from './gait'
import { type Body, type Sky, type SkyMode, moonRow, skyAt } from '../sky'
import { CAMP_AFTER_MS, STRIKE_MS, strikeAt, weatherAt } from './atmosphere'

// Side-scrolling journey scene. Pure presentation: it is told what to show and never touches saves.
// shortcut: all art is drawn in code from these specs; swap in pixel-art sprites later in Phase 3.

/** 'stand' is having arrived: the ground stops with the traveler, so the landmark stays put on it. */
export type Mode = 'walk' | 'stroll' | 'stand' | 'rest'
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
  sky: SkyMode
}
export interface Scene {
  set(state: SceneState): void
  destroy(): void
}

const H = 300 // design height; everything scales from this
const W = 1200 // width of one repeating strip
const GROUND = 250
/** Where the traveler's feet are, and everything that stands on the ground with them. */
const FEET = GROUND + 4
const MOON_R = 11
/** How far down the view the sky reaches its horizon colour: about where the hills begin. */
const SKYLINE = 0.58
const FPS = 30
/** Under reduced motion only slow fades are left to draw. */
const FPS_REDUCED = 10
// Design units per second. Set by the traveler's legs: faster and the feet would blur or slide.
const SPEED = { walk: 30, stroll: 15, stand: 0, rest: 0 }

/** Seconds in profile before turning to face us, getting down to sit (or up), and cheering at a landmark. */
const TURN_S = 0.22
const SIT_S = 0.35
const CHEER_S = 2.5
const HOPS_S = 1.1
const BLINK_EVERY_S = 4.3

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
    { kind: 'hills', color: 0x2a4c57, base: 175, amp: 35, speed: 0.08 },
    { kind: 'hills', color: 0x5d7f4d, base: 208, amp: 22, speed: 0.25 },
    { kind: 'bushes', color: 0x4f7a3f, base: 238, amp: 9, speed: 0.55, count: 10 },
    { kind: 'flat', color: 0x6f9a4f, base: GROUND, amp: 0, speed: 1, count: 40, fleck: 0x8cb565,
      deco: { colors: [0xf3ece0, 0xe8c25a, 0xd9708a], count: 26, stem: 0x3f6b3c } },
  ],
  [Biome.Forest]: [
    { kind: 'hills', color: 0x23434d, base: 175, amp: 30, speed: 0.08 },
    { kind: 'trees', color: 0x2b4d2c, base: 215, amp: 40, speed: 0.3, count: 34 },
    { kind: 'trees', color: 0x1f3a22, base: 240, amp: 70, speed: 0.6, count: 12 },
    { kind: 'bushes', color: 0x24472a, base: 246, amp: 8, speed: 0.8, count: 8 },
    { kind: 'flat', color: 0x3f6b3c, base: GROUND, amp: 0, speed: 1, count: 40, fleck: 0x5a8a4c,
      deco: { colors: [0xc9553f, 0xe8dcc0, 0x7a6ac0], count: 16, stem: 0x3f6b3c } },
  ],
  [Biome.Hills]: [
    { kind: 'peaks', color: 0x2a4c57, base: 175, amp: 80, speed: 0.08, snow: true },
    { kind: 'peaks', color: 0x6f6458, base: 212, amp: 55, speed: 0.25, snow: true },
    { kind: 'rocks', color: 0x6a6258, base: 244, amp: 11, speed: 0.7, count: 9, fleck: 0x8a8070 },
    { kind: 'flat', color: 0x8a7d6b, base: GROUND, amp: 0, speed: 1, count: 40, fleck: 0xa89a85,
      deco: { colors: [0x6a6258, 0xb0a28a], count: 14 } },
  ],
}

type SkyStops = [number, number, number, number]
const SKY_NIGHT: SkyStops = [0x071a26, 0x0a2431, 0x164048, 0x245451]
const SKY_DAWN: SkyStops = [0x103039, 0x194249, 0x626f62, 0xa08865]
const SKY_DAY: SkyStops = [0x194c59, 0x215b66, 0x447f7e, 0x6c9b90]
const SKY_DUSK: SkyStops = [0x0d3547, 0x1c4f60, 0x7d6a5e, 0xd6925a]

export function skyStops({ light, glow, rising }: Sky): SkyStops {
  const twilight = rising ? SKY_DAWN : SKY_DUSK
  return SKY_NIGHT.map((night, i) => mix(mix(night, SKY_DAY[i], light), twilight[i], glow)) as SkyStops
}

const gradientAt = (stops: SkyStops, t: number) => {
  const f = t * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(f))
  return mix(stops[i], stops[i + 1], f - i)
}

/** Where the sun or moon hangs over the hills. */
const inView = ({ x, up }: Body, viewW: number) => ({ x: viewW * x, y: GROUND - 40 - 170 * up })

/** One seamless strip: every wave completes whole cycles in W, so copies tile without a seam. */
function drawStrip(g: GraphicsContext, l: Layer, seed: number) {
  const rnd = mulberry32(seed)
  const light = mix(l.color, 0xffffff, 0.1) // the sunlit edge of hills, trees and bushes
  const tri = (t: number) => 1 - Math.abs(2 * (t - Math.floor(t)) - 1)
  if (l.kind === 'hills' || l.kind === 'peaks') {
    const [k1, k2] = l.kind === 'hills' ? [3, 7] : [5, 11]
    const p = rnd()
    const waveAt = (x: number) => {
      const t = x / W
      return l.kind === 'hills'
        ? 0.5 + 0.35 * Math.sin((t * k1 + p) * Math.PI * 2) + 0.15 * Math.sin(t * k2 * Math.PI * 2)
        : 0.7 * tri(t * k1 + p) + 0.3 * tri(t * k2)
    }
    for (let x = 0; x < W; x += 4) g.rect(x, l.base - l.amp * waveAt(x), 4, H)
    g.fill(l.color)
    for (let x = 0; x < W; x += 4) g.rect(x, l.base - l.amp * waveAt(x), 4, 2)
    g.fill(light)
    if (l.snow) {
      // A cap from the summit down to a level snowline, with a ragged lower edge.
      const line = l.base - l.amp * 0.74
      for (let x = 0; x < W; x += 4) {
        const top = l.base - l.amp * waveAt(x)
        const depth = line - top + Math.floor(rnd() * 4) * 2
        if (top < line) g.rect(x, top, 4, depth)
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
      for (let r = 0; r < 6; r++) g.rect(cx - ((r + 1) * h) / 12, l.base - h + r * row, ((r + 1) * h) / 24, 2)
      g.fill(light)
    }
  } else if (l.kind === 'bushes' || l.kind === 'rocks') {
    g.rect(0, l.base, W, H).fill(l.color)
    // Stepped mounds read as round at this resolution; rocks are flatter and get a light top edge.
    const tiers = l.kind === 'bushes' ? [1, 0.85, 0.55] : [1, 0.75, 0.4] // widest at the ground
    const tops: { cx: number; r: number; topY: number }[] = []
    for (let i = 0; i < (l.count ?? 0); i++) {
      const cx = rnd() * W
      const r = l.amp * (0.7 + rnd() * 0.7)
      const th = (l.kind === 'bushes' ? r : r * 0.6) / tiers.length
      tiers.forEach((w, k) => g.rect(cx - r * w, l.base - (k + 1) * th, 2 * r * w, th + 1))
      tops.push({ cx, r, topY: l.base - tiers.length * th })
    }
    g.fill(l.color)
    if (l.kind === 'rocks') {
      for (const { cx, r, topY } of tops) g.rect(cx - r * 0.4, topY, r * 0.8, 2)
      g.fill(l.fleck ?? l.color)
    } else {
      for (const { cx, r, topY } of tops) g.rect(cx - r * 0.55, topY, r * 0.8, 1.5)
      g.fill(light)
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

interface BiomeSet {
  c: Container
  /** Copies of one drawing side by side, scrolled together. */
  parts: { copies: Graphics[]; speed: number }[]
  alpha: number
}

function buildSet(layers: Layer[], seed: number): BiomeSet {
  const c = new Container()
  const parts = layers.map((l, i) => {
    const drawing = new GraphicsContext()
    drawStrip(drawing, l, seed + i * 101)
    const copies = [0, 1, 2].map(() => new Graphics(drawing)) // one geometry, shared
    c.addChild(...copies)
    return { copies, speed: l.speed }
  })
  c.visible = false
  return { c, parts, alpha: 0 }
}

/** `v` brought into 0…size, for negative values too. */
const wrap = (v: number, size: number) => ((v % size) + size) % size

/** Sets alpha and drops invisible things from rendering: Pixi still draws objects whose alpha is 0. */
const fade = (c: Container, alpha: number) => {
  c.alpha = alpha
  c.visible = alpha > 0.01
}

/** One coloured pixel block. Cheap to move every frame, unlike redrawing a Graphics. */
const block = (w: number, h: number, color: number, alpha = 1) => {
  const s = new Sprite(Texture.WHITE)
  s.width = w
  s.height = h
  s.tint = color
  s.alpha = alpha
  return s
}

function buildFrame(rows: string[], pal: Record<string, number>) {
  const g = new Graphics()
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/(.)\1*/g)) {
      const color = pal[m[1]]
      if (color !== undefined) g.rect(m.index! * PX, (y - rows.length) * PX, m[0].length * PX, PX).fill(color)
    }
  })
  g.x = -8 * PX
  g.visible = false // `show` turns on the one wanted
  return g
}

function buildTraveler() {
  const c = new Container()
  let frames: Record<string, Graphics> = {}
  let current = 'idle'
  /** Shows exactly one frame. */
  const show = (name: string) => {
    if (name === current && frames[name]?.visible) return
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

/** Two crossed logs between stones, lit from above. */
const LOGS = [
  '..hb........bh..',
  '..bbbb....bbbb..',
  '.o..bbbbbbbb..o.',
  'ooobbbb..bbbbooo',
]
function buildFire() {
  const c = new Container()
  const flames = FLAMES.map((rows) => buildFrame(rows, FLAME))
  for (const f of flames) f.position.set(-5 * PX, -PX)
  const logs = buildFrame(LOGS, { h: 0xb98055, b: 0x6b4a2a, o: 0x9a94a0 })
  logs.visible = true
  c.addChild(...flames, logs)
  /** Shows the flames as they are at `t` seconds. */
  const burn = (t: number) => flames.forEach((f, i) => (f.visible = i === Math.floor(t * 7) % flames.length))
  return { c, burn }
}

// Landmarks are drawn standing on y = 0, centred on x = 0. Each is a handful of rects.
const STONE = 0x6f7672
const DARK = 0x1c2a2e
const LIT = 0xffc766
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
      const falls = [-6, -2, 2, 5, -4].map((x, i) => {
        const s = block(2, 6, 0xe8f6ff, 0.65)
        s.x = x
        return { s, phase: i * 11 }
      })
      const foam = [-12, 8].map((x, i) => {
        const s = block(4, 3, 0xe8e4f0, 0.75)
        s.x = x
        return { s, dir: i ? -1 : 1 }
      })
      c.addChild(...falls.map((f) => f.s), ...foam.map((f) => f.s))
      return {
        g: c,
        update: (t, _dark, reduced) => {
          for (const f of falls) f.s.y = -56 + (((reduced ? 0 : t * 34) + f.phase) % 44)
          for (const f of foam) f.s.y = -9 + (reduced ? 0 : Math.sin(t * 2.4) * 1.5 * f.dir)
        },
      }
    }
    case 'shepherd-hut':
      r(-14, -20, 28, 16, 0xe8dcc0); g.poly([-17, -20, 0, -30, 17, -20]).fill(0x5a5a6a); r(-3, -14, 6, 10, DARK)
      for (const x of [-12, 10]) r(x, -4, 3, 4, 0x3a2418) // wheels
      for (const x of [22, 32]) { r(x, -8, 8, 5, 0xf3ece0); r(x + 6, -9, 3, 3, DARK) }
      break
  }
  return { g: c }
}

export async function createScene(host: HTMLElement, onFootfall?: () => void): Promise<Scene> {
  const app = new Application()
  await app.init({
    resizeTo: host,
    background: SKY_NIGHT[0],
    antialias: false,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
    powerPreference: 'low-power', // a quiet scene that runs for hours: battery over speed
  })
  app.ticker.maxFPS = FPS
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
    app.destroy(true, { children: true, context: true })
    throw e
  }
  requestAnimationFrame(() => (canvas.style.opacity = '1'))

  const root = new Container()
  app.stage.addChild(root)

  // The sky is a one-pixel-wide gradient stretched over the view, so it has no visible bands.
  const skyCanvas = document.createElement('canvas')
  skyCanvas.width = 1
  skyCanvas.height = 128
  const skyCtx = skyCanvas.getContext('2d')
  const skyTexture = new Texture({ source: new CanvasSource({ resource: skyCanvas, scaleMode: 'linear' }) })
  const skySprite = new Sprite(skyTexture)
  const drawSky = (stops: SkyStops) => {
    if (!skyCtx) return
    for (let y = 0; y < skyCanvas.height; y++) {
      skyCtx.fillStyle = `#${gradientAt(stops, Math.min(1, y / skyCanvas.height / SKYLINE)).toString(16).padStart(6, '0')}`
      skyCtx.fillRect(0, y, 1, 1)
    }
    skyTexture.source.update()
  }
  root.addChild(skySprite)

  // Each biome's landscape is drawn the first time the traveler sees it.
  const land = new Container()
  const sets = new Map<Biome, BiomeSet>()
  const setFor = (biome: Biome) => {
    let s = sets.get(biome)
    if (!s) {
      sets.set(biome, (s = buildSet(BIOMES[biome], 7 + biome)))
      land.addChild(s.c)
    }
    return s
  }

  // Sky furniture sits behind the landscape layers; the lighting overlay and weather sit in front.
  const rnd = mulberry32(99)
  const stars = new Graphics()
  for (let i = 0; i < 60; i++) stars.rect(rnd() * W, rnd() * 150, 1.5, 1.5)
  stars.fill(0xf3ece0)
  const sun = new Graphics()
  sun.circle(0, 0, 28).fill({ color: 0xffffff, alpha: 0.08 })
    .circle(0, 0, 18).fill({ color: 0xffffff, alpha: 0.18 })
    .circle(0, 0, 10).fill({ color: 0xffffff, alpha: 0.95 })
  const moon = new Graphics()
  const drawMoon = (now: Sky) => {
    moon.clear()
    for (let y = -MOON_R; y < MOON_R; y += PX) {
      const [from, to] = moonRow(y + PX / 2, MOON_R, now).map((v) => Math.round(v / PX) * PX)
      if (to > from) moon.rect(from, y, to - from, PX)
    }
    moon.fill(0xf0e8c8)
  }
  const moonHalo = new Graphics()
  for (const r of [34, 25, 17]) moonHalo.circle(0, 0, r).fill({ color: 0xd9e6d8, alpha: 0.035 })
  moonHalo.blendMode = 'add'

  const clouds = new Graphics()
  const puffs = Array.from({ length: 7 }, (_, i) => ({ x: (i * W) / 7 + rnd() * 60, y: 30 + rnd() * 70, w: 90 + rnd() * 50, lean: rnd() }))
  // Stepped rows that touch but never overlap: an overlap would show as a brighter band at partial alpha.
  const cloudRow = (inset: number, dy: number, h: number) => {
    for (const { x, y, w, lean } of puffs) {
      const left = x + w * inset * (0.4 + 0.6 * lean)
      for (const dx of [0, W]) clouds.rect(left + dx, y + dy, w * (1 - inset), h) // second copy keeps the drift seamless
    }
  }
  cloudRow(0.62, -10, 5)
  cloudRow(0.34, -5, 5)
  cloudRow(0, 0, 7)
  clouds.fill(0xe8e4f0)
  cloudRow(0.08, 7, 4)
  clouds.fill(0xbdb8d0) // shaded underside

  const birds = new Container()

  const mist = new Graphics()
  for (let i = 0; i < 8; i++) {
    const y0 = 140 + i * 20
    mist.rect(-W, y0, W * 5, i < 7 ? 20 : H).fill({ color: 0xdfe3ee, alpha: 0.15 + (i / 7) * 0.85 })
  }
  root.addChild(stars, sun, moonHalo, moon, clouds, birds, land, mist)

  // Only the landmark at this destination is ever built; most sessions show one or none.
  const landmarkLayer = new Container()
  const landmarks: LandmarkView[] = []
  const buildFor = (type: PoiType) => {
    if (landmarks.some((l) => l.type === type)) return
    const built = buildLandmark(type)
    built.g.y = FEET
    fade(built.g, 0)
    landmarks.push({ type, ...built })
    landmarkLayer.addChild(built.g)
  }
  const tent = buildTent()
  tent.y = FEET
  tent.alpha = 0
  const traveler = buildTraveler()
  traveler.c.y = FEET
  const shadow = block(24, 2, 0x06202c, 0.34)
  shadow.y = GROUND + 3
  const leaves = new Container()
  const fireflies = new Container()
  fireflies.blendMode = 'add'
  root.addChild(landmarkLayer, tent, shadow, traveler.c, leaves, fireflies)

  const overlay = block(1, H, 0x06202c)
  // Dawn and dusk light, multiplied so it warms what it falls on instead of lying over it like a film.
  const warmth = block(1, H, 0xffffff)
  warmth.blendMode = 'multiply'
  const glow = new Graphics()
  for (let r = 48; r > 0; r -= 4) glow.circle(0, 0, r).fill({ color: 0xffa040, alpha: 0.1 }) // stacked rings fake a soft falloff
  glow.blendMode = 'add'
  const fire = buildFire()
  const rain = new Container()
  const snow = new Container()
  const flash = block(1, H, 0xe8eeff, 0)
  const RAIN_SLANT = 0.25 // sideways per unit fallen; the streaks lean the way they move
  const drops = Array.from({ length: 90 }, () => {
    const d = { x: rnd(), y: rnd(), v: 0.8 + rnd() * 0.6 }
    // Slower drops are further away: shorter and fainter.
    const near = (d.v - 0.8) / 0.6
    const streak = block(1, 6 + near * 5, 0xaac4e0, 0.35 + near * 0.35)
    streak.rotation = Math.atan(RAIN_SLANT)
    const size = near > 0.5 ? 3 : 2
    const flake = block(size, size, 0xf4f8ff, 0.55 + near * 0.35)
    rain.addChild(streak)
    snow.addChild(flake)
    return { ...d, streak, flake }
  })
  const splashes = Array.from({ length: 18 }, (_, i) => {
    const s = block(3, 1, 0xc4d8ee)
    rain.addChild(s)
    return { s, phase: rnd(), seed: i }
  })
  const fireflyGlow = new GraphicsContext().circle(0, 0, 4).fill({ color: 0xe8f080, alpha: 0.25 })
  const fireflyList = Array.from({ length: 14 }, () => {
    const c = new Container()
    const core = block(1.5, 1.5, 0xe8f080)
    core.position.set(-0.75)
    c.addChild(new Graphics(fireflyGlow), core)
    fireflies.addChild(c)
    return {
      c,
      x: rnd(),
      y: 185 + rnd() * 62,
      phase: rnd() * Math.PI * 2,
      vx: (rnd() - 0.5) * 0.015,
      vy: 0.6 + rnd() * 0.8,
      pulse: 1.5 + rnd() * 2,
    }
  })
  const leafList = Array.from({ length: 10 }, (_, i) => {
    const s = block(3, 2, [0x5a8a4c, 0x8a9a48, 0xc98a4a, 0xa8603a][i % 4])
    leaves.addChild(s)
    return { s, x: rnd(), y: rnd(), phase: rnd() * Math.PI * 2, vy: 0.06 + rnd() * 0.05 }
  })
  const birdList = Array.from({ length: 5 }, () => {
    const wings = [-1, 1].map((side) => {
      const s = block(3, 1, 0x2a2d45)
      s.anchor.set(0, 0.5)
      birds.addChild(s)
      return { s, side }
    })
    return { wings, x: rnd(), y: 36 + rnd() * 72, speed: 0.022 + rnd() * 0.012, phase: rnd() * Math.PI * 2 }
  })
  root.addChild(warmth, overlay, glow, fire.c, rain, snow, flash)

  let state: SceneState = { biome: Biome.Grass, mode: 'stroll', arrived: false, sky: 'real' }
  let first = true // the opening frame shows the scene as it is, without easing into it
  const gait = newGait()
  /** 0 standing, 1 sitting; in between the traveler is getting down or up. */
  let sitting = 0
  /** Seconds since the last step. */
  let still = Infinity
  let t = 0
  let animT = 0
  let drift = 0
  let sky = skyAt(Date.now(), state.sky)
  /** When `sky` was worked out, and what the gradient and the moon were last drawn for. */
  let skyTime = 0
  let drawnSky = ''
  let drawnMoon = ''
  /** Seconds into the arrival cheer; it waits for the traveler to stand still. */
  let cheering = Infinity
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

  let viewW = W
  let viewH = H
  let landmarkX = 0
  /** Ground covered when the landmark, or the camp, stands at its usual spot. They belong to the ground and move with it. */
  let landmarkAt = 0
  let campAt = 0
  const layout = () => {
    const { width, height } = app.screen
    // The host's bottom padding is the room its page needs under the traveler's feet. A tiny window keeps half its height.
    const room = parseFloat(getComputedStyle(host).paddingBottom) || 0
    const s = Math.min(height / H, Math.max(height / 2, height - room) / FEET)
    viewW = width / s
    viewH = height / s
    skySprite.setSize(viewW, H)
    for (const cover of [overlay, warmth, flash]) cover.setSize(viewW, viewH)
    root.scale.set(s)
    traveler.c.x = viewW < 220 ? Math.max(28, viewW * 0.25) : Math.max(60, viewW * 0.4)
    shadow.x = traveler.c.x - 12
    landmarkX = Math.min(traveler.c.x + 100, viewW - 36)
    fire.c.y = FEET
    glow.y = GROUND - 6
  }
  layout()
  app.renderer.on('resize', layout)

  app.ticker.add(({ deltaMS }) => {
    const dt = deltaMS / 1000
    t += dt
    // Stop walking first, then sit; get up first, then walk.
    const resting = state.mode === 'rest'
    const goal = SPEED[state.mode]
    if (state.reduced) gait.speed = 0
    else {
      const landed = advance(gait, sitting > 0 ? 0 : goal, dt)
      if (landed > 0) onFootfall?.()
    }
    const { offset, speed } = gait
    still = speed > 0 ? 0 : still + dt
    const down = resting && speed === 0 && (still > TURN_S || sitting > 0)
    sitting = first || state.reduced ? Number(resting) : Math.min(1, Math.max(0, sitting + (down ? dt : resting ? 0 : -dt) / SIT_S))
    const want = BIOMES[state.biome] ? state.biome : Biome.Grass
    const front = setFor(want)
    // The new biome fades in over the old one, which stays solid behind it until it is covered; fading both at once
    // would let the sky and the old trees show through the hills.
    if (land.children.at(-1) !== front.c) land.addChild(front.c)
    front.alpha = first ? 1 : front.alpha + (1 - front.alpha) * Math.min(1, dt * 1.5)
    if (front.alpha > 0.99) front.alpha = 1
    for (const s of sets.values()) {
      if (s !== front && front.alpha === 1) s.alpha = Math.max(0, s.alpha - dt)
      fade(s.c, s.alpha)
      if (!s.c.visible) continue
      for (const p of s.parts) {
        const x0 = -((offset * p.speed) % W)
        p.copies.forEach((g, k) => {
          g.x = x0 + k * W
          g.visible = g.x < viewW && g.x > -W
        })
      }
    }
    if (state.arrived && state.landmark) buildFor(state.landmark)
    // Placed where the traveler will come to a halt, so it slows down with the ground and stops with it.
    if (state.arrived && !wasArrived) landmarkAt = offset + (state.reduced ? 0 : stoppingDistance(gait))
    for (const l of landmarks) {
      l.g.x = landmarkX + landmarkAt - offset
      const here = state.arrived && state.landmark === l.type
      // Left behind, it stays solid and passes out of view with the ground.
      const passing = !state.arrived && !state.reduced && l.g.alpha > 0 && l.g.x > -60
      const target = here || passing ? 1 : 0
      fade(l.g, target && l.g.alpha > 0.99 ? 1 : l.g.alpha + (target - l.g.alpha) * (first ? 1 : Math.min(1, dt)))
    }
    if (resting && !restSince) restSince = performance.now()
    if (!resting) restSince = 0
    const camping = resting && performance.now() - restSince > CAMP_AFTER_MS
    if (camping && camp < 0.01) campAt = offset
    camp += ((camping ? 1 : 0) - camp) * Math.min(1, dt * (camping ? 0.8 : 4)) // pack up quickly, settle in slowly
    fade(tent, camp)
    tent.x = Math.min(traveler.c.x + 40, viewW - 40) + campAt - offset
    fire.c.x = glow.x = Math.min(traveler.c.x + 26, viewW - 20) + campAt - offset
    // Reopening a session that had already arrived is not a new arrival.
    if (state.arrived && !wasArrived && !first) cheering = 0
    if (!state.arrived || resting) cheering = Infinity
    wasArrived = state.arrived
    const facing = speed === 0 && still > TURN_S
    if (facing) cheering += dt
    const cheer = facing && cheering < CHEER_S
    const shut = !state.reduced && t % BLINK_EVERY_S < 0.13
    traveler.show(
      speed > 0 ? `walk${walkFrame(offset)}`
        : !facing ? 'side'
        : sitting >= 1 ? (shut ? 'sitBlink' : 'sit')
        : sitting > 0.35 ? 'crouch'
        : cheer ? 'cheer'
        : shut ? 'blink' : 'idle',
    )
    // Two small hops for joy, back on the ground in between and at the end.
    const hop = cheer && !state.reduced && cheering < HOPS_S ? Math.abs(Math.sin((cheering / HOPS_S) * Math.PI * 2)) * 5 : 0
    traveler.c.y = FEET - hop
    shadow.alpha = 0.28 - hop * 0.02

    // Atmosphere: slow wall-clock sky, eased so weather and light never pop.
    const now = Date.now()
    if (Math.abs(now - skyTime) >= 1000) {
      sky = skyAt(now, state.sky)
      skyTime = now
      const stops = skyStops(sky)
      if (stops.join() !== drawnSky) {
        drawSky(stops)
        drawnSky = stops.join()
      }
      const face = `${Math.round(sky.lit * 40)}${sky.litRight}`
      if (face !== drawnMoon) {
        drawMoon(sky)
        drawnMoon = face
      }
    }
    const { light } = sky
    const dark = 1 - light
    const weather = weatherAt(now, state.biome)
    const ease2 = first ? 1 : Math.min(1, dt * 0.3)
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
      if (l.g.visible) l.update?.(animT, dark, !!state.reduced)
    }
    const night = Math.max(0, dark - 0.3) / 0.7
    fade(stars, sky.stars * (1 - cloud * 0.85) * (1 - sky.moonlight * 0.4))
    sun.position.copyFrom(inView(sky.sun, viewW))
    fade(sun, Math.min(1, Math.max(0, sky.sun.up) * 1.4) * (1 - cloud * 0.75) * (1 - rainAmt * 0.5))
    sun.tint = mix(0xffa860, 0xfff0c8, Math.min(1, Math.max(0, sky.sun.up) * 1.3))
    moon.position.copyFrom(inView(sky.moon, viewW))
    moonHalo.position.copyFrom(moon.position)
    fade(moon, night * Math.min(1, Math.max(0, sky.moon.up) * 1.4) * (1 - cloud * 0.85))
    fade(moonHalo, moon.alpha * sky.lit)
    fade(clouds, cloud * 0.55)
    clouds.x = -((offset * 0.04 + drift * 3) % W)
    fade(mist, mistAmt * 0.35)
    warmth.tint = mix(0xffffff, sky.rising ? 0xe6cdb0 : 0xeab08a, sky.glow)
    warmth.visible = sky.glow > 0
    fade(overlay, (0.42 - 0.14 * sky.moonlight) * dark ** 2 + 0.08 * cloud + 0.1 * rainAmt + 0.1 * stormAmt)
    // Ambient biome particles: fireflies at night in Grass/Forest, falling leaves in Forest, distant birds in clear daylight.
    const fireflyTarget = want === Biome.Grass || want === Biome.Forest ? night * (1 - rainAmt) * (1 - snowAmt) : 0
    const leafTarget = want === Biome.Forest ? 1 - snowAmt : 0
    const birdTarget = weather === 'clear' ? Math.max(0, (light - 0.35) / 0.65) : 0
    fireflyAmt += (fireflyTarget - fireflyAmt) * ease2
    leafAmt += (leafTarget - leafAmt) * ease2
    birdAmt += (birdTarget - birdAmt) * ease2
    fade(fireflies, state.reduced ? 0 : fireflyAmt)
    fade(leaves, state.reduced ? 0 : 0.75 * leafAmt)
    fade(birds, state.reduced ? 0 : 0.55 * birdAmt)
    if (fireflies.visible) {
      for (const f of fireflyList) {
        f.c.x = wrap((f.x + drift * f.vx) * viewW - offset * 0.8, viewW + 16) - 8
        f.c.y = f.y + Math.sin(drift * f.vy + f.phase) * 7
        f.c.alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(drift * f.pulse + f.phase))
      }
    }
    if (leaves.visible) {
      for (const l of leafList) {
        l.s.x = wrap(l.x * viewW - offset, viewW + 32) - 16 + Math.sin(drift * 1.4 + l.phase) * 14
        l.s.y = ((l.y + drift * l.vy) % 1) * (GROUND + 10) - 4 // enters from above the view, never out of thin air
      }
    }
    if (birds.visible) {
      for (const b of birdList) {
        const x = -20 + ((b.x + drift * b.speed) % 1) * (viewW + 40)
        const wing = Math.sin(drift * 4.5 + b.phase) * 2
        for (const { s, side } of b.wings) {
          s.position.set(x, b.y)
          s.rotation = Math.atan2(-wing, 3 * side)
          s.width = Math.hypot(3, wing)
        }
      }
    }
    // Fire glows brighter as it gets darker; it flickers unless motion is reduced.
    const flick = state.reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.3)
    fade(fire.c, camp)
    fire.burn(state.reduced ? 0 : t)
    fade(glow, camp * (0.15 + 0.35 * dark) * flick)
    fade(rain, rainAmt)
    fade(snow, snowAmt)
    if (rain.visible) {
      for (const d of drops) {
        const fall = ((d.y + drift * d.v * 1.5) % 1) * (viewH + 12)
        d.streak.position.set(d.x * (viewW + viewH * RAIN_SLANT) - fall * RAIN_SLANT, fall - 12)
      }
      // Drops landing on the ground: each one flickers out, then lands somewhere else.
      for (const sp of splashes) {
        const turn = drift * 2.5 + sp.phase
        const spot = hash(sp.seed, Math.floor(turn), 0)
        const age = turn % 1
        sp.s.position.set(spot * viewW - (age * speed) / 2.5, GROUND + 4 + hash(sp.seed, Math.floor(turn), 1) * 42 - Math.sin(age * Math.PI) * 2)
        sp.s.alpha = age < 0.5 ? 0.6 * (1 - age * 2) : 0
      }
    }
    if (snow.visible) {
      for (const d of drops) {
        d.flake.position.set(d.x * viewW + Math.sin(drift * 0.8 + d.y * 20) * 6, ((d.y + drift * d.v * 0.12) % 1) * (viewH + 4) - 4)
      }
    }
    // Lightning: the same wall-clock strikes the sound uses. Skipped when motion is reduced, since flashes are the harshest motion here.
    const hit = strikeAt(now)
    if (hit !== undefined && hit <= now && hit > lastStrike && now - hit < STRIKE_MS) {
      lastStrike = hit
      if (weather === 'storm' && !state.reduced) flashAmt = 0.6
    }
    flashAmt = Math.max(0, flashAmt - dt * 2.5)
    fade(flash, flashAmt)
    first = false
  })

  const onVisibility = () => (document.hidden ? app.ticker.stop() : app.ticker.start())
  document.addEventListener('visibilitychange', onVisibility)

  return {
    set: (s) => {
      if (s.palette !== state.palette) traveler.paint(paletteById(s.palette))
      if (s.sky !== state.sky) skyTime = 0 // show the other sky at once
      state = s
      app.ticker.maxFPS = s.reduced ? FPS_REDUCED : FPS
    },
    destroy: () => {
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      // `context` too: without it the drawings' geometry outlives the scene, once per session.
      app.destroy(true, { children: true, context: true })
      skyTexture.destroy(true)
    },
  }
}
