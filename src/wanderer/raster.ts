export type Color = number

/** `a` moved toward `b` by `t`, channel by channel. */
export const mix = (a: Color, b: Color, t: number): Color => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

export interface Raster {
  w: number
  h: number
  data: Uint8ClampedArray<ArrayBuffer>
  /** The colour at a pixel, or undefined where nothing is drawn. */
  get(x: number, y: number): Color | undefined
  px(x: number, y: number, c: Color): void
  rect(x: number, y: number, w: number, h: number, c: Color): void
  poly(points: [number, number][], c: Color): void
  line(x0: number, y0: number, x1: number, y1: number, c: Color): void
  /** Rows of characters, each looked up in `pal`; unknown ones are see-through. */
  sprite(rows: string[], x: number, y: number, pal: Record<string, Color>): void
}

/** A small pixel canvas without a DOM, so what it draws can be tested. Off-canvas drawing is ignored. */
export function raster(w: number, h: number): Raster {
  const data = new Uint8ClampedArray(w * h * 4)
  const px = (x: number, y: number, c: Color) => {
    x = Math.round(x)
    y = Math.round(y)
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const i = (y * w + x) * 4
    data[i] = c >> 16
    data[i + 1] = (c >> 8) & 255
    data[i + 2] = c & 255
    data[i + 3] = 255
  }
  return {
    w,
    h,
    data,
    px,
    get(x, y) {
      const i = (y * w + x) * 4
      return data[i + 3] ? (data[i] << 16) | (data[i + 1] << 8) | data[i + 2] : undefined
    },
    rect(x, y, rw, rh, c) {
      for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) px(x + i, y + j, c)
    },
    poly(points, c) {
      const ys = points.map(([, y]) => y)
      for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
        const at = y + 0.5
        const cuts: number[] = []
        points.forEach(([ax, ay], i) => {
          const [bx, by] = points[(i + 1) % points.length]
          if (ay <= at !== by <= at) cuts.push(ax + ((at - ay) * (bx - ax)) / (by - ay))
        })
        cuts.sort((a, b) => a - b)
        for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.round(cuts[i]); x < Math.round(cuts[i + 1]); x++) px(x, y, c)
      }
    },
    line(x0, y0, x1, y1, c) {
      const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1))
      for (let i = 0; i <= n; i++) px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c)
    },
    sprite(rows, x, y, pal) {
      rows.forEach((row, j) => [...row].forEach((ch, i) => pal[ch] !== undefined && px(x + i, y + j, pal[ch])))
    },
  }
}
