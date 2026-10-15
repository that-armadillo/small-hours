import { Application, Container, Graphics } from 'pixi.js'
import { Biome, mulberry32 } from './generate'
import { daylight, weatherAt } from './atmosphere'

// Side-scrolling journey scene. Pure presentation: it is told what to show and never touches saves.
// shortcut: all art is drawn in code from these specs; swap in pixel-art sprites later in Phase 3.

export type Mode = 'walk' | 'stroll' | 'rest'
export interface SceneState {
  biome: Biome
  mode: Mode
  arrived: boolean
}
export interface Scene {
  set(state: SceneState): void
  destroy(): void
}

const H = 300 // design height; everything scales from this
const W = 1200 // width of one repeating strip
const GROUND = 250
const CAMP_AFTER_MS = 60_000 // a rest this long turns into a campsite
const SPEED = { walk: 60, stroll: 18, rest: 0 } // design units per second

type Kind = 'hills' | 'peaks' | 'trees' | 'flat'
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
}

const BIOMES: Record<number, Layer[]> = {
  [Biome.Grass]: [
    { kind: 'hills', color: 0x4b4a70, base: 175, amp: 35, speed: 0.08 },
    { kind: 'hills', color: 0x5d7f4d, base: 208, amp: 22, speed: 0.25 },
    { kind: 'flat', color: 0x6f9a4f, base: GROUND, amp: 0, speed: 1, count: 40, fleck: 0x8cb565 },
  ],
  [Biome.Forest]: [
    { kind: 'hills', color: 0x3e3d62, base: 175, amp: 30, speed: 0.08 },
    { kind: 'trees', color: 0x2b4d2c, base: 215, amp: 40, speed: 0.3, count: 34 },
    { kind: 'trees', color: 0x1f3a22, base: 240, amp: 70, speed: 0.6, count: 12 },
    { kind: 'flat', color: 0x3f6b3c, base: GROUND, amp: 0, speed: 1, count: 40, fleck: 0x5a8a4c },
  ],
  [Biome.Hills]: [
    { kind: 'peaks', color: 0x4b4a70, base: 175, amp: 80, speed: 0.08 },
    { kind: 'peaks', color: 0x6f6458, base: 212, amp: 55, speed: 0.25 },
    { kind: 'flat', color: 0x8a7d6b, base: GROUND, amp: 0, speed: 1, count: 40, fleck: 0xa89a85 },
  ],
}

const SKY = [0x1b1a2e, 0x3a2f55, 0x7a4f6e, 0xc98a6b]
const mix = (a: number, b: number, t: number) => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}
const skyAt = (t: number) => {
  const f = t * (SKY.length - 1)
  const i = Math.min(SKY.length - 2, Math.floor(f))
  return mix(SKY[i], SKY[i + 1], f - i)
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
  } else if (l.kind === 'trees') {
    g.rect(0, l.base, W, H).fill(l.color)
    for (let i = 0; i < (l.count ?? 0); i++) {
      const cx = 20 + rnd() * (W - 40)
      const h = l.amp * (0.7 + rnd() * 0.5)
      const row = h / 6
      for (let r = 0; r < 6; r++) g.rect(cx - ((r + 1) * h) / 12, l.base - h + r * row, ((r + 1) * h) / 6, row + 1)
      g.fill(l.color)
    }
  } else {
    g.rect(0, l.base, W, H).fill(l.color)
    for (let i = 0; i < (l.count ?? 0); i++) g.rect(rnd() * W, l.base + 4 + rnd() * 30, 6, 2)
    g.fill(l.fleck ?? l.color)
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
const PAL: Record<string, number> = {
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
const FRAMES: Record<string, string[]> = {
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
const WALK = ['a', 'p1', 'b', 'p2']

function buildFrame(rows: string[]) {
  const g = new Graphics()
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/(.)\1*/g)) {
      const color = PAL[m[1]]
      if (color !== undefined) g.rect(m.index! * PX, (y - rows.length) * PX, m[0].length * PX, PX).fill(color)
    }
  })
  g.x = -8 * PX
  return g
}

function buildTraveler() {
  const c = new Container()
  const frames = Object.fromEntries(Object.entries(FRAMES).map(([k, rows]) => [k, buildFrame(rows)]))
  for (const f of Object.values(frames)) c.addChild(f)
  /** Shows exactly one frame. */
  const show = (name: string) => {
    for (const [k, f] of Object.entries(frames)) f.visible = k === name
  }
  show('idle')
  return { c, show }
}

function buildTent() {
  const g = new Graphics()
  g.poly([0, 0, 18, -26, 36, 0]).fill(0xc9784a)
  g.poly([18, -15, 11, 0, 25, 0]).fill(0x3a2418)
  return g
}

function buildLandmark() {
  const g = new Graphics()
  g.rect(0, -50, 16, 50).fill(0x2a2438)
  g.rect(-3, -58, 22, 8).fill(0x2a2438)
  g.rect(6, -34, 4, 7).fill(0xf2b880)
  return g
}

export async function createScene(host: HTMLElement): Promise<Scene> {
  const app = new Application()
  await app.init({
    resizeTo: host,
    background: SKY[0],
    antialias: false,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  })
  app.ticker.maxFPS = 30
  const canvas = app.canvas
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity 1.5s'
  host.appendChild(canvas)
  requestAnimationFrame(() => (canvas.style.opacity = '1'))

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const root = new Container()
  app.stage.addChild(root)

  const sky = new Graphics()
  const bands = 24
  for (let i = 0; i < bands; i++) sky.rect(-W, (i * H) / bands, W * 5, H / bands + 1).fill(skyAt((i / bands) * 0.85))
  root.addChild(sky)

  const sets = Object.entries(BIOMES).map(([biome, layers]) => ({ biome: Number(biome), ...buildSet(layers, 7 + Number(biome)) }))
  for (const s of sets) root.addChild(s.c)

  // Sky furniture sits behind the landscape layers; the lighting overlay and weather sit in front.
  const rnd = mulberry32(99)
  const stars = new Graphics()
  for (let i = 0; i < 60; i++) stars.rect(rnd() * W, rnd() * 150, 1.5, 1.5)
  stars.fill(0xf3ece0)
  const moon = new Graphics().circle(0, 0, 11).fill(0xf3ece0).circle(4, -3, 10).fill(0x1b1a2e)
  moon.y = 48
  root.addChildAt(stars, 1)
  root.addChildAt(moon, 2)

  const clouds = new Graphics()
  for (let i = 0; i < 7; i++) {
    const cx = (i * W) / 7 + rnd() * 60
    const cy = 30 + rnd() * 70
    const w = 90 + rnd() * 50
    for (const dx of [0, W]) clouds.rect(cx + dx, cy, w, 12).rect(cx + dx + 14, cy - 8, 50, 10) // second copy keeps the drift seamless
  }
  clouds.fill(0xe8e4f0)
  const mist = new Graphics().rect(-W, 150, W * 5, 130).fill(0xdfe3ee)
  const aboveLayers = root.children.length
  root.addChildAt(clouds, aboveLayers)
  root.addChildAt(mist, aboveLayers)

  const landmark = buildLandmark()
  landmark.y = GROUND + 4
  landmark.alpha = 0
  const tent = buildTent()
  tent.y = GROUND + 4
  tent.alpha = 0
  const traveler = buildTraveler()
  traveler.c.y = GROUND + 4
  root.addChild(landmark, tent, traveler.c)

  const overlay = new Graphics().rect(-W, 0, W * 5, H).fill(0xffffff)
  const glow = new Graphics()
  for (const r of [46, 34, 22, 12]) glow.circle(0, 0, r).fill({ color: 0xffa040, alpha: 0.3 }) // stacked rings fake a soft falloff
  glow.blendMode = 'add'
  const flame = new Graphics().rect(-3, -7, 6, 7).fill(0xff8a30).rect(-1.5, -11, 3, 5).fill(0xffd070)
  const rain = new Graphics()
  const drops = Array.from({ length: 90 }, () => ({ x: rnd(), y: rnd(), v: 0.8 + rnd() * 0.6 }))
  root.addChild(overlay, glow, flame, rain)

  let state: SceneState = { biome: Biome.Grass, mode: 'stroll', arrived: false }
  let snap = true
  let offset = 0
  let speed = 0
  let t = 0
  let cheerUntil = 0
  let wasArrived = false
  let restSince = 0
  let camp = 0
  let cloud = 0
  let rainAmt = 0
  let mistAmt = 0

  const layout = () => {
    const s = app.screen.height / H
    root.scale.set(s)
    traveler.c.x = Math.max(60, (app.screen.width / s) * 0.4)
    landmark.x = traveler.c.x + 60
    tent.x = traveler.c.x + 40
    flame.x = glow.x = traveler.c.x + 26
    flame.y = GROUND + 4
    glow.y = GROUND - 6
    moon.x = (app.screen.width / s) * 0.75
  }
  layout()
  app.renderer.on('resize', layout)

  app.ticker.add(({ deltaMS }) => {
    const dt = deltaMS / 1000
    const ease = Math.min(1, dt * 2)
    t += dt
    speed += ((reduced.matches ? 0 : SPEED[state.mode]) - speed) * ease
    offset += speed * dt
    const want = BIOMES[state.biome] ? state.biome : Biome.Grass
    for (const s of sets) {
      s.alpha = snap ? (s.biome === want ? 1 : 0) : s.alpha + ((s.biome === want ? 1 : 0) - s.alpha) * Math.min(1, dt * 1.5)
      s.c.alpha = s.alpha
      s.c.visible = s.alpha > 0.01
      for (const p of s.parts) p.strip.x = -((offset * p.speed) % W)
    }
    snap = false
    landmark.alpha += ((state.arrived ? 1 : 0) - landmark.alpha) * Math.min(1, dt)
    // Moving figure bobs and swings its legs; a resting one sits down with its legs stretched out in front.
    const resting = state.mode === 'rest'
    if (resting && !restSince) restSince = performance.now()
    if (!resting) restSince = 0
    const camping = resting && performance.now() - restSince > CAMP_AFTER_MS
    camp += ((camping ? 1 : 0) - camp) * Math.min(1, dt * (camping ? 0.8 : 4)) // pack up quickly, settle in slowly
    tent.alpha = camp
    const moving = !reduced.matches && !resting
    if (state.arrived && !wasArrived) cheerUntil = t + 2.5
    wasArrived = state.arrived
    const stepping = moving && speed > 4
    const step = Math.floor(t * (state.mode === 'walk' ? 5 : 2.5)) % 4
    traveler.show(resting ? 'sit' : t < cheerUntil ? 'cheer' : stepping ? WALK[step] : 'idle')
    traveler.c.y = GROUND + 4 - (stepping && step % 2 ? PX : 0) // body rises on the passing frames

    // Atmosphere: slow wall-clock sky, eased so weather and light never pop.
    const now = Date.now()
    const light = daylight(now)
    const dark = 1 - light
    const weather = weatherAt(now)
    const ease2 = Math.min(1, dt * 0.3)
    cloud += ((weather === 'clear' ? 0.15 : weather === 'mist' ? 0.4 : 1) - cloud) * ease2
    rainAmt += ((weather === 'rain' ? 1 : 0) - rainAmt) * ease2
    mistAmt += ((weather === 'mist' ? 1 : 0) - mistAmt) * ease2
    const night = Math.max(0, dark - 0.3) / 0.7
    stars.alpha = moon.alpha = night * (1 - cloud * 0.85)
    clouds.alpha = cloud * 0.55
    clouds.x = -((offset * 0.04 + t * 3) % W)
    mist.alpha = mistAmt * 0.35
    overlay.tint = mix(0xff8a50, 0x0a1030, dark)
    overlay.alpha = 0.55 * dark + 0.2 * (1 - Math.abs(2 * light - 1)) + 0.1 * cloud + 0.12 * rainAmt
    // Fire glows brighter as it gets darker; it flickers unless motion is reduced.
    const flick = reduced.matches ? 1 : 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.3)
    flame.visible = camp > 0.05
    flame.alpha = camp
    flame.scale.y = flick
    glow.alpha = camp * (0.15 + 0.35 * dark) * flick
    rain.clear()
    if (rainAmt > 0.02) {
      const w = app.screen.width / root.scale.x
      for (const d of drops) {
        const x = d.x * w
        const y = ((d.y + t * d.v * 1.5) % 1) * H
        rain.moveTo(x, y).lineTo(x - 2, y + 8)
      }
      rain.stroke({ width: 1, color: 0xaac4e0, alpha: 0.55 * rainAmt })
    }
  })

  const onVisibility = () => (document.hidden ? app.ticker.stop() : app.ticker.start())
  document.addEventListener('visibilitychange', onVisibility)

  return {
    set: (s) => {
      state = s
    },
    destroy: () => {
      document.removeEventListener('visibilitychange', onVisibility)
      app.destroy(true, { children: true })
    },
  }
}
