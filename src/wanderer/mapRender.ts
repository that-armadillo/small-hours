import type { Palette } from './cosmetics'
import { Biome, type Point, type Region, SIZE, hash, tileIndex } from './generate'
import { FRAMES, PAL } from './sprite'

// Canvas drawing for the map. shortcut: art is drawn in code; swap in illustrations in Phase 3.
export const TILE = 16 // canvas pixels per tile
export const WORLD = SIZE * TILE
export const MINI_TILE = 2
export const MINI_WORLD = SIZE * MINI_TILE

const SHADES: Record<Biome, [string, string, string]> = {
  [Biome.Water]: ['#2f6072', '#346878', '#2a586a'],
  [Biome.Grass]: ['#6e8140', '#768845', '#697c3c'],
  [Biome.Forest]: ['#41592f', '#465f32', '#3c522b'],
  [Biome.Hills]: ['#836c50', '#897254', '#7b6547'],
}
const FLOWERS = ['#d89085', '#e3b75a', '#e8cba3']
const FOG = ['#0a222c', '#0c2731']

type Rect = [number, number, number, number]
const PINE: Rect[] = [[3, 0, 2, 2], [2, 2, 4, 2], [1, 4, 6, 2], [0, 6, 8, 2]]
const PEAK: Rect[] = [[3, 0, 2, 2], [2, 2, 4, 2], [1, 4, 6, 2], [0, 6, 8, 3]]
const SNOW: Rect[] = [[3, 0, 2, 2], [2, 2, 4, 1]]

const NEIGHBOURS: [number, number, Rect][] = [
  [0, -1, [0, 0, TILE, 2]],
  [0, 1, [0, TILE - 2, TILE, 2]],
  [-1, 0, [0, 0, 2, TILE]],
  [1, 0, [TILE - 2, 0, 2, TILE]],
]

export function drawTerrain(ctx: CanvasRenderingContext2D, region: Region, explored: string) {
  const seen = (x: number, y: number) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && explored[tileIndex(x, y)] === '1'
  const biomeAt = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < SIZE && y < SIZE ? (region.tiles[tileIndex(x, y)] as Biome) : undefined
  const fill = (px: number, py: number, color: string, rects: Rect[], dx = 0, dy = 0) => {
    ctx.fillStyle = color
    for (const [x, y, w, h] of rects) ctx.fillRect(px + x + dx, py + y + dy, w, h)
  }

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const px = x * TILE, py = y * TILE
      const n = hash(region.seed + 7, x, y)
      const n2 = hash(region.seed + 11, x, y)
      if (!seen(x, y)) {
        ctx.fillStyle = FOG[n < 0.5 ? 0 : 1]
        ctx.fillRect(px, py, TILE, TILE)
        if (n2 > 0.96) fill(px, py, '#1a444c', [[Math.floor(n * 14), Math.floor(n2 * 14) % 14, 2, 2]])
        // A checkered fringe where fog meets explored land, so the edge dissolves instead of stepping.
        ctx.fillStyle = '#15404a'
        for (const [dx, dy] of NEIGHBOURS) {
          if (!seen(x + dx, y + dy)) continue
          for (let i = 0; i < TILE; i += 2) {
            for (let j = 0; j < 4; j += 2) {
              if ((i + j) % 4) continue
              const d = dx || dy > 0 ? TILE - 2 - j : j // depth from the explored side
              ctx.fillRect(px + (dx ? (dx > 0 ? d : j) : i), py + (dx ? i : dy > 0 ? d : j), 2, 2)
            }
          }
        }
        continue
      }

      const biome = biomeAt(x, y) as Biome
      // Four quadrants, each a slightly different shade, so a plain field isn't flat.
      for (let i = 0; i < 4; i++) {
        const shade = SHADES[biome][Math.floor(hash(region.seed + 3, x * 2 + (i & 1), y * 2 + (i >> 1)) * 3)]
        ctx.fillStyle = shade
        ctx.fillRect(px + (i & 1) * 8, py + (i >> 1) * 8, 8, 8)
      }

      if (biome === Biome.Water) {
        if (n < 0.4) fill(px, py, '#5a939b', [[2 + Math.floor(n2 * 6), 4 + Math.floor(n * 20) % 8, 5, 1]])
        for (const [dx, dy, edge] of NEIGHBOURS) {
          const b = biomeAt(x + dx, y + dy)
          if (b !== undefined && b !== Biome.Water && seen(x + dx, y + dy)) fill(px, py, '#9cbdae', [edge])
        }
      } else {
        if (biome === Biome.Grass) {
          if (n < 0.5) fill(px, py, '#8a9850', [[3, 9, 1, 3], [5, 8, 1, 4], [11, 4, 1, 3]], Math.floor(n2 * 4))
          if (n2 < 0.12) fill(px, py, FLOWERS[Math.floor(n * 30) % 3], [[2 + Math.floor(n * 20) % 11, 3 + Math.floor(n2 * 80) % 10, 2, 2]])
        } else if (biome === Biome.Forest) {
          fill(px, py, '#364a25', [[1, 12, 5, 3]]) // shade under the trees
          if (n < 0.9) {
            fill(px, py, '#2d4022', PINE, 1, 1)
            fill(px, py, '#533622', [[3, 8, 2, 3]], 1, 1)
          }
          if (n2 > 0.45) {
            fill(px, py, '#26391e', PINE, 8, 5)
            fill(px, py, '#533622', [[3, 8, 2, 2]], 8, 5)
          }
        } else if (n < 0.6) {
          fill(px, py, '#9f8563', PEAK, 4, 3)
          fill(px, py, '#dec29c', SNOW, 4, 3)
        } else {
          fill(px, py, '#69553c', [[3, 10, 3, 2], [9, 5, 2, 2]])
        }
        for (const [dx, dy, edge] of NEIGHBOURS) {
          if (biomeAt(x + dx, y + dy) === Biome.Water && seen(x + dx, y + dy)) fill(px, py, '#be9f69', [edge]) // sandy shore
        }
      }

      // Soft edge where the explored land meets the fog.
      for (const [dx, dy, edge] of NEIGHBOURS) {
        if (!seen(x + dx, y + dy)) {
          ctx.globalAlpha = 0.4
          fill(px, py, '#0a222c', [edge])
          ctx.globalAlpha = 1
        }
      }
    }
  }
}

/** Routes (dotted) and the traveler. Cheap enough to redraw on every hover. */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  at: Point,
  routes: { path: Point[]; color: string; alpha: number }[],
  [G, g, l]: Palette['cloak'],
) {
  ctx.clearRect(0, 0, WORLD, WORLD)
  for (const { path, color, alpha } of routes) {
    ctx.globalAlpha = alpha
    // Dark under-dots keep the route readable over any terrain.
    ctx.fillStyle = '#1c0f08'
    path.forEach((p, i) => i % 2 === 0 && ctx.fillRect(p.x * TILE + 4, p.y * TILE + 4, 8, 8))
    ctx.fillStyle = color
    path.forEach((p, i) => i % 2 === 0 && ctx.fillRect(p.x * TILE + 6, p.y * TILE + 6, 4, 4))
  }
  ctx.globalAlpha = 1

  // Two canvas pixels per art pixel, feet on the tile. The figure is larger than its tile, so it stays findable zoomed out.
  const pal: Record<string, number> = { ...PAL, G, g, l }
  const rows = FRAMES.idle
  const left = at.x * TILE + TILE / 2 - rows[0].length
  const top = (at.y + 1) * TILE - rows.length * 2
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (pal[ch] === undefined) return
    ctx.fillStyle = `#${pal[ch].toString(16).padStart(6, '0')}`
    ctx.fillRect(left + x * 2, top + y * 2, 2, 2)
  }))
}

export interface MiniMapOptions {
  explored?: string
  reachedIds?: Iterable<string>
  position?: Point
}

/** Deterministic miniature map for a region card in the Atlas. */
export function drawMiniMap(ctx: CanvasRenderingContext2D, region: Region, opts?: MiniMapOptions) {
  const explored = opts?.explored
  const seen = (x: number, y: number) => !explored || explored[tileIndex(x, y)] === '1'
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const px = x * MINI_TILE
      const py = y * MINI_TILE
      if (!seen(x, y)) {
        ctx.fillStyle = FOG[0]
        ctx.fillRect(px, py, MINI_TILE, MINI_TILE)
        continue
      }
      const biome = region.tiles[tileIndex(x, y)] as Biome
      const n = hash(region.seed + 3, x, y)
      ctx.fillStyle = SHADES[biome][Math.floor(n * 3)]
      ctx.fillRect(px, py, MINI_TILE, MINI_TILE)
      if (biome === Biome.Forest && n < 0.45) {
        ctx.fillStyle = '#2d4022'
        ctx.fillRect(px, py, 1, 1)
      } else if (biome === Biome.Hills && n < 0.25) {
        ctx.fillStyle = '#dec29c'
        ctx.fillRect(px, py, 1, 1)
      } else if (biome === Biome.Water && n < 0.2) {
        ctx.fillStyle = '#5a939b'
        ctx.fillRect(px, py, 1, 1)
      }
    }
  }

  const reached = new Set(opts?.reachedIds ?? [])
  for (const poi of region.pois) {
    const px = poi.x * MINI_TILE
    const py = poi.y * MINI_TILE
    if (reached.has(poi.id)) {
      ctx.fillStyle = '#1c0f08'
      ctx.fillRect(px - 1, py - 1, 4, 4)
      ctx.fillStyle = '#ffb84a'
      ctx.fillRect(px, py, 2, 2)
    } else if (seen(poi.x, poi.y)) {
      ctx.globalAlpha = 0.65
      ctx.fillStyle = '#e6c793'
      ctx.fillRect(px, py, 2, 2)
      ctx.globalAlpha = 1
    }
  }

  if (opts?.position) {
    const px = opts.position.x * MINI_TILE
    const py = opts.position.y * MINI_TILE
    ctx.fillStyle = '#1c0f08'
    ctx.fillRect(px - 1, py - 1, 4, 4)
    ctx.fillStyle = '#fff0c8'
    ctx.fillRect(px, py, 2, 2)
  }
}
