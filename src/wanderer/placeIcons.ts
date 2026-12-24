import type { PoiType } from './generate'
import { type Raster, raster } from './raster'

// One small drawing per kind of place, for the journal. 18 × 16 art pixels, standing on the bottom edge.
export const ICON_W = 18
export const ICON_H = 16

const STONE = 0x9a94a0
const PALE = 0xc2bcc8
const SHADE = 0x6f6a7a
const GRASS = 0x6f9a4f
const WOOD = 0x8a5a3c
const DARK = 0x2a1812
const ROOF = 0xb0413e
const WINDOW = 0xffc766
const CREAM = 0xe8dcc0
const LEAF = 0x3a6a37
const LEAF_DARK = 0x2b4d2c
const WATER = 0x7ac0c8

const grass = (o: Raster, c = GRASS) => o.rect(0, 14, 18, 2, c)
const house = (o: Raster, x: number, w: number, wall: number, roof: number, top: number) => {
  o.rect(x, top, w, 14 - top, wall)
  o.poly([[x - 1, top], [x + w / 2, top - 5], [x + w + 1, top]], roof)
}

const DRAW: Record<PoiType, (o: Raster) => void> = {
  watchtower: (o) => {
    grass(o)
    o.rect(6, 5, 6, 9, STONE)
    o.rect(6, 5, 1, 9, PALE)
    o.rect(5, 3, 8, 3, SHADE)
    for (const x of [5, 8, 11]) o.rect(x, 1, 2, 2, SHADE)
    o.rect(8, 7, 2, 2, WINDOW)
    o.rect(8, 11, 2, 3, DARK)
  },
  ruins: (o) => {
    grass(o)
    o.rect(1, 5, 3, 9, STONE)
    o.rect(1, 5, 1, 9, PALE)
    o.rect(6, 9, 3, 5, SHADE)
    o.rect(11, 3, 3, 11, STONE)
    o.rect(11, 3, 1, 11, PALE)
    o.rect(9, 3, 7, 2, SHADE)
    o.rect(15, 12, 3, 2, SHADE)
  },
  village: (o) => {
    grass(o)
    house(o, 1, 6, CREAM, ROOF, 8)
    house(o, 10, 7, 0xd8c3a5, 0x9c4a3a, 7)
    o.rect(3, 10, 2, 2, WINDOW)
    o.rect(12, 9, 2, 2, WINDOW)
    o.rect(14, 11, 2, 3, DARK)
  },
  campsite: (o) => {
    grass(o)
    o.poly([[1, 14], [7, 4], [13, 14]], 0xc9784a)
    o.poly([[7, 8], [4, 14], [10, 14]], DARK)
    o.rect(14, 12, 3, 2, 0xf0702a)
    o.rect(15, 10, 1, 3, WINDOW)
  },
  windmill: (o) => {
    grass(o)
    o.poly([[6, 6], [12, 6], [13, 14], [5, 14]], 0xa87f58)
    o.poly([[5, 6], [9, 2], [13, 6]], ROOF)
    o.rect(8, 11, 2, 3, DARK)
    for (let i = 1; i < 7; i++) for (const [x, y] of [[9 + i, 6 - i * 0.9], [9 - i, 6 + i * 0.9], [9 - i * 0.9, 6 - i], [9 + i * 0.9, 6 + i]]) o.px(x, y, CREAM)
  },
  orchard: (o) => {
    grass(o)
    for (const x of [1, 10]) {
      o.rect(x + 3, 9, 1, 5, WOOD)
      o.rect(x, 4, 7, 5, LEAF)
      o.rect(x + 1, 3, 5, 1, GRASS)
      for (const [i, j] of [[1, 5], [4, 6], [3, 4]]) o.px(x + i, j, 0xd0453e)
    }
  },
  clearing: (o) => {
    grass(o)
    o.poly([[4, 1], [8.5, 12], [0, 12]], LEAF)
    o.rect(3, 12, 2, 2, 0x5a3e2b)
    o.poly([[14, 3], [18, 12], [10, 12]], LEAF_DARK)
    o.rect(13, 12, 2, 2, 0x5a3e2b)
    o.rect(8, 12, 1, 2, 0xe8c25a)
  },
  shrine: (o) => {
    grass(o)
    o.rect(2, 3, 14, 2, ROOF)
    o.rect(4, 6, 10, 1, ROOF)
    o.rect(4, 5, 2, 9, 0xc4562e)
    o.rect(12, 5, 2, 9, 0xc4562e)
    o.rect(8, 11, 2, 3, STONE)
  },
  'ancient-tree': (o) => {
    grass(o)
    o.rect(7, 7, 4, 7, WOOD)
    o.rect(5, 12, 8, 2, WOOD)
    o.rect(2, 2, 14, 6, LEAF)
    o.rect(4, 0, 10, 3, GRASS)
    o.rect(1, 4, 16, 3, LEAF)
    o.rect(8, 9, 2, 2, DARK)
  },
  hermitage: (o) => {
    grass(o, LEAF_DARK)
    house(o, 4, 9, 0x8a6a4c, LEAF, 8)
    o.rect(5, 10, 2, 2, WINDOW)
    o.rect(9, 10, 2, 4, DARK)
    o.rect(12, 2, 2, 4, STONE)
  },
  pond: (o) => {
    grass(o)
    o.rect(3, 10, 12, 1, 0x5a9aa8)
    o.rect(1, 11, 16, 3, WATER)
    o.rect(4, 12, 4, 1, 0xd5e6e4)
    o.rect(14, 4, 1, 7, LEAF)
    o.rect(14, 3, 1, 3, WOOD)
    o.rect(16, 6, 1, 5, LEAF)
  },
  cave: (o) => {
    o.poly([[0, 16], [3, 6], [8, 2], [13, 4], [18, 16]], STONE)
    o.poly([[0, 16], [3, 6], [8, 2], [7, 8], [5, 16]], 0xb8b2be)
    o.rect(7, 9, 5, 7, 0x1a1018)
    o.rect(8, 8, 3, 1, 0x1a1018)
  },
  overlook: (o) => {
    o.poly([[0, 16], [0, 7], [10, 7], [13, 9], [8, 16]], STONE)
    o.rect(0, 6, 11, 2, GRASS)
    o.rect(8, 1, 1, 5, WOOD)
    o.rect(9, 1, 4, 2, ROOF)
    o.rect(12, 14, 6, 2, 0x5f94b0)
  },
  'standing-stones': (o) => {
    grass(o, 0x4a7a3c)
    o.rect(2, 5, 4, 9, STONE)
    o.rect(2, 5, 1, 9, PALE)
    o.rect(7, 1, 4, 13, STONE)
    o.rect(7, 1, 1, 13, PALE)
    o.rect(13, 6, 3, 8, SHADE)
  },
  'hot-spring': (o) => {
    o.rect(1, 12, 16, 4, STONE)
    o.rect(3, 13, 12, 2, WATER)
    for (const [x, y] of [[5, 8], [6, 5], [9, 9], [10, 6], [13, 8], [12, 5]]) o.rect(x, y, 1, 3, 0xd5e6e4)
  },
  inn: (o) => {
    grass(o)
    house(o, 1, 12, CREAM, 0x5a5a6a, 7)
    o.rect(3, 9, 2, 2, WINDOW)
    o.rect(9, 9, 2, 2, WINDOW)
    o.rect(6, 10, 2, 4, DARK)
    o.rect(15, 5, 1, 9, WOOD)
    o.rect(14, 6, 4, 3, 0xe8c25a)
  },
  well: (o) => {
    grass(o)
    o.rect(4, 9, 10, 5, STONE)
    o.rect(4, 9, 10, 1, PALE)
    o.rect(5, 4, 1, 5, WOOD)
    o.rect(12, 4, 1, 5, WOOD)
    o.poly([[3, 5], [9, 0], [15, 5]], ROOF)
    o.rect(9, 5, 1, 3, CREAM)
  },
  'mushroom-ring': (o) => {
    grass(o, 0x4a7a3c)
    for (const [x, tall] of [[1, 4], [7, 8], [13, 5]]) {
      o.rect(x + 1, 14 - tall, 2, tall, CREAM)
      o.rect(x, 12 - tall, 4, 3, 0xd0453e)
      o.rect(x + 1, 11 - tall, 2, 1, 0xd0453e)
      o.px(x + 1, 12 - tall, 0xf3ece0)
    }
  },
  lodge: (o) => {
    grass(o, LEAF_DARK)
    house(o, 2, 14, WOOD, LEAF_DARK, 7)
    for (const y of [9, 11, 13]) o.rect(2, y, 14, 1, 0x6e4630)
    o.rect(4, 8, 3, 3, WINDOW)
    o.rect(10, 9, 3, 5, DARK)
  },
  waterfall: (o) => {
    o.rect(1, 2, 16, 14, SHADE)
    o.rect(1, 1, 16, 2, GRASS)
    o.rect(7, 1, 5, 13, WATER)
    o.rect(8, 2, 1, 11, 0xd5e6e4)
    o.rect(3, 14, 13, 2, 0x5a9aa8)
    o.rect(6, 13, 7, 1, 0xf3ece0)
  },
  'shepherd-hut': (o) => {
    grass(o)
    o.rect(1, 5, 10, 7, 0x4f7f86)
    o.rect(0, 4, 12, 2, 0x5a5a6a)
    o.rect(3, 7, 2, 2, WINDOW)
    o.rect(7, 7, 2, 5, DARK)
    for (const x of [2, 8]) o.rect(x, 12, 2, 2, DARK)
    o.rect(13, 11, 4, 2, 0xf3ece0)
    o.rect(16, 10, 2, 2, DARK)
  },
}

export function placeIcon(type: PoiType): Raster {
  const o = raster(ICON_W, ICON_H)
  DRAW[type](o)
  return o
}
