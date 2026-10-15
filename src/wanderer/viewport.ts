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
