import { Application, Container, Graphics } from 'pixi.js'
import { Biome, mulberry32 } from './generate'

// Side-scrolling journey scene. Pure presentation: it is told what to show and never touches saves.
// shortcut: all art is drawn in code from these specs; swap in real illustrations in Phase 3.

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

function buildTraveler() {
  const body = new Graphics()
  body.rect(-7, -13, 4, 9).fill(0x8a5a3c) // pack
  body.rect(-4, -14, 8, 14).fill(0xf2b880) // tunic
  body.rect(-3, -21, 6, 6).fill(0xf3ece0) // head
  const legA = new Graphics().rect(-1, 0, 2, 6).fill(0x5a3e2b)
  const legB = new Graphics().rect(-1, 0, 2, 6).fill(0x5a3e2b)
  legA.y = legB.y = -6
  legA.x = -2
  legB.x = 2
  const c = new Container()
  body.y = -6
  c.addChild(legA, legB, body)
  return { c, body, legA, legB }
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

  const landmark = buildLandmark()
  landmark.y = GROUND + 4
  landmark.alpha = 0
  const traveler = buildTraveler()
  traveler.c.y = GROUND + 4
  root.addChild(landmark, traveler.c)

  let state: SceneState = { biome: Biome.Grass, mode: 'stroll', arrived: false }
  let snap = true
  let offset = 0
  let speed = 0
  let t = 0
  let squat = 0

  const layout = () => {
    const s = app.screen.height / H
    root.scale.set(s)
    traveler.c.x = Math.max(60, (app.screen.width / s) * 0.4)
    landmark.x = traveler.c.x + 60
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
    const moving = !reduced.matches && state.mode !== 'rest'
    const swing = moving ? Math.sin(t * (state.mode === 'walk' ? 8 : 4)) : 0
    squat += ((state.mode === 'rest' ? 1 : 0) - squat) * ease
    traveler.body.y = -6 + squat * 6 + (moving ? -Math.abs(swing) * 1.2 : 0)
    for (const [leg, side] of [[traveler.legA, -1], [traveler.legB, 1]] as const) {
      leg.x = side * 2 * (1 - squat) + (side === -1 ? swing : -swing) * 2
      leg.y = -6 + squat * 3
      leg.rotation = (-Math.PI / 2) * squat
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
