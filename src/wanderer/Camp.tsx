import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from '../motion'
import { routeHash } from '../route'
import { useStore } from '../store'
import { useSky } from '../useSky'
import type { CampProps } from '../worlds'
import { Wardrobe } from './CustomizeView'
import { type CampLayout, campLayout, campLife, campScale, isTall, paintCamp } from './camp'
import { paletteById, paletteFor } from './cosmetics'
import { isSave } from './save'

const WORLD_ID = 'wanderer'
/** Milliseconds between steps of the flames and sparks: pixel-art pace, and cheap enough to leave open all evening. */
const FLICKER_MS = 110

/** The traveler's camp. On Home the tent, journal and map are the way to them. */
export function WandererCamp({ kind, children }: CampProps) {
  const host = useRef<HTMLDivElement>(null)
  const painted = useRef<HTMLCanvasElement>(null)
  const moving = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<{ w: number; h: number }>()
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  const save = isSave(raw) ? raw : undefined
  const palette = save ? paletteFor(save) : paletteById()
  const sky = useSky()
  const still = useReducedMotion()

  useLayoutEffect(() => {
    const measure = () => {
      const { clientWidth: w, clientHeight: h } = host.current!
      if (w && h) setSize((s) => (s?.w === w && s.h === h ? s : { w, h }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(host.current!)
    return () => ro.disconnect()
  }, [])

  const scale = size ? campScale(kind, size.w, size.h) : 1
  const layout = useMemo(() => size && campLayout(kind, Math.ceil(size.w / scale), Math.ceil(size.h / scale), scale), [kind, size, scale])

  useLayoutEffect(() => {
    const ctx = painted.current?.getContext('2d')
    if (!ctx || !layout) return
    const { w, h, data } = paintCamp(layout, sky, palette.cloak)
    ctx.canvas.width = w
    ctx.canvas.height = h
    ctx.putImageData(new ImageData(data, w, h), 0, 0)
  }, [layout, sky, palette])

  useEffect(() => {
    const ctx = moving.current?.getContext('2d')
    if (!ctx || !layout) return
    ctx.canvas.width = layout.w
    ctx.canvas.height = layout.h
    const draw = () => {
      if (document.hidden) return
      ctx.clearRect(0, 0, layout.w, layout.h)
      for (const [x, y, color] of campLife(layout, sky, still ? 0 : performance.now() / 1000)) {
        ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`
        ctx.fillRect(x, y, 1, 1)
      }
    }
    draw()
    if (still) return
    const id = setInterval(draw, FLICKER_MS)
    return () => clearInterval(id)
  }, [layout, sky, still])

  const fit = layout && { width: layout.w * scale, height: layout.h * scale }
  return (
    <div
      ref={host}
      className={`camp camp-${kind}${size && isTall(size.w, size.h) ? ' is-tall' : ''}`}
      style={layout && ({ '--post': `${(layout.post ?? 0) * scale}px`, '--ground': `${layout.ground * scale}px` } as React.CSSProperties)}
    >
      <canvas ref={painted} style={fit} aria-hidden="true" />
      <canvas ref={moving} style={fit} aria-hidden="true" />
      {children}
      {kind === 'home' && layout && <Things layout={layout} scale={scale} hasSave={!!save} />}
    </div>
  )
}

/** The things in camp you can use, laid over their drawings. The tent waits for a traveler to live in it. */
function Things({ layout: { tent, book, map, ground }, scale, hasSave }: { layout: CampLayout; scale: number; hasSave: boolean }) {
  const [choosing, setChoosing] = useState(false)
  const over = (x: number, y: number, w: number, h: number) => ({ left: x * scale, top: y * scale, width: w * scale, height: h * scale })
  const link = (view: 'journal' | 'world') => routeHash({ view, worldId: WORLD_ID })
  return (
    <>
      {hasSave && tent !== undefined && (
        <button className="thing" style={over(tent, ground - 32, 50, 38)} onClick={() => setChoosing(true)}><span>Tent</span></button>
      )}
      {book && <a className="thing" href={link('journal')} style={over(book.x - 2, book.y - 3, 32, 18)}><span>Journal</span></a>}
      {map && <a className="thing" href={link('world')} style={over(map.x, map.y - 2, 60, book ? book.y + 17 - map.y : 25)}><span>Map</span></a>}
      {choosing && <Wardrobe onClose={() => setChoosing(false)} />}
    </>
  )
}
