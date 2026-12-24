/** Pan/zoom maths for the map. x/y are the stage's offset in viewport pixels; k is the zoom factor. */
export interface View {
  k: number
  x: number
  y: number
}

export const MAX_ZOOM = 4

/** Zoomed out as far as it goes: the whole map fits in the viewport. */
export const minZoom = (vw: number, vh: number, world: number) => Math.min(vw, vh) / world

// A map smaller than the viewport on an axis sits centred; a bigger one can't be dragged past its edges.
const fit = (offset: number, view: number, stage: number) =>
  stage <= view ? (view - stage) / 2 : Math.min(0, Math.max(view - stage, offset))

export function clampView(v: View, vw: number, vh: number, world: number): View {
  const k = Math.min(MAX_ZOOM, Math.max(minZoom(vw, vh, world), v.k))
  return { k, x: fit(v.x, vw, world * k), y: fit(v.y, vh, world * k) }
}

/** Zoom by `factor`, keeping the point under (px, py) fixed. */
export function zoomAt(v: View, factor: number, px: number, py: number, vw: number, vh: number, world: number): View {
  const k = Math.min(MAX_ZOOM, Math.max(minZoom(vw, vh, world), v.k * factor))
  const f = k / v.k
  return clampView({ k, x: px - (px - v.x) * f, y: py - (py - v.y) * f }, vw, vh, world)
}

/** A view at zoom k with the stage point (wx, wy) in the middle of the viewport. */
export const centerOn = (wx: number, wy: number, k: number, vw: number, vh: number, world: number): View =>
  clampView({ k, x: vw / 2 - wx * k, y: vh / 2 - wy * k }, vw, vh, world)

type LabelSide = 'below' | 'right' | 'left'
interface Spot {
  id: string
  name: string
  /** Placed before the rest. */
  first?: boolean
  left: number
  top: number
}

/** Which side of its marker each name goes on so that none overlap; a name with no room inside `view` is left out. In screen pixels. */
export function placeLabels(spots: Spot[], view: { w: number; h: number; top: number }): Map<string, LabelSide> {
  const [CHAR, LINE, GAP] = [9, 22, 12]
  type Box = { x: number; y: number; w: number; h: number }
  const marks: (Box & { id: string })[] = spots.map((s) => ({ id: s.id, x: s.left - 9, y: s.top - 9, w: 18, h: 18 }))
  const names: Box[] = []
  const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  const out = new Map<string, LabelSide>()
  for (const s of [...spots].sort((a, b) => Number(!!b.first) - Number(!!a.first))) {
    const w = s.name.length * CHAR
    const sides: [LabelSide, number, number][] = [
      ['below', s.left - w / 2, s.top + GAP],
      ['right', s.left + GAP, s.top - LINE / 2],
      ['left', s.left - GAP - w, s.top - LINE / 2],
    ]
    for (const [side, x, y] of sides) {
      const box = { x, y, w, h: LINE }
      if (x < 0 || y < view.top || x + w > view.w || y + LINE > view.h) continue
      if (names.some((n) => hits(n, box)) || marks.some((m) => m.id !== s.id && hits(m, box))) continue
      names.push(box)
      out.set(s.id, side)
      break
    }
  }
  return out
}
