import { useEffect, useMemo, useRef, useState } from 'react'
import { duration } from '../components'
import { useStore } from '../store'
import { paletteFor } from './cosmetics'
import { Biome, type PointOfInterest, distances, tileIndex } from './generate'
import { tale } from './lore'
import { TILE, WORLD, drawOverlay, drawTerrain } from './mapRender'
import { reducedMotion } from '../motion'
import { statsFor } from './rewards'
import { MS_PER_TILE, type WandererSave, isSave, newSave, regionFor } from './save'
import { MOVE_ON_PCT, canMoveOn, canStart, destinationName, moveOn, nextDestinationName, rumour, routeFrom, setDestination, setNext, stopIds, toggleStop, travel } from './travel'
import { type View, centerOn, clampView, minZoom, placeLabels, zoomAt } from './viewport'

const WORLD_ID = 'wanderer'

const BIOME_NAMES: Record<Biome, string> = {
  [Biome.Water]: 'by the water',
  [Biome.Grass]: 'in the grasslands',
  [Biome.Forest]: 'in the forest',
  [Biome.Hills]: 'in the foothills',
}

/** The map fills a computer's screen, so there it opens on the whole region; on a phone, on the traveler. */
const ROOMY = 700

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** "tap" on touch screens, "click" with a mouse or trackpad. */
const press = () => (window.matchMedia?.('(pointer: coarse)').matches ? 'tap' : 'click')

export interface PanelProps {
  /**
   * Credited time of the running session, and only then. The map shows where the traveler is right now, and a pick adds
   * a stop to the end of the walk: the place being walked to can't be changed.
   */
  liveMs?: number
  /** Lets the map offer to begin once a destination is chosen. */
  onStart?: () => void
}

/** Half the widest map card plus a margin, and the height it needs above a place. */
const TIP_HALF = 146
const TIP_ROOM = 200

export function WandererPanel({ liveMs, onStart }: PanelProps) {
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  const saveWorld = useStore((s) => s.saveWorld)
  const valid = isSave(raw)

  // First visit (or a reset): create the world. An unreadable save is kept, not overwritten.
  useEffect(() => {
    if (raw === undefined && liveMs === undefined) saveWorld(WORLD_ID, newSave())
  }, [raw, saveWorld, liveMs === undefined])

  if (!valid) return raw === undefined ? null : <p className="prose">This world's save couldn't be read.</p>
  return <WandererMap stored={raw} liveMs={liveMs} onStart={onStart} />
}

const MAP_ID = 'wanderer-map'
// The explored mask each region was last shown with, so coming back after a session can lift the fog off what's new.
// Presentation only: kept in memory, so a reload simply shows the map as it is.
const lastShown = new Map<number, string>()
const LIFT = { delay: 350, duration: 1800 }
const INITIAL_ZOOM = 2
const PAN_STEP = 80
const GLIDE_MS = 350

function WandererMap({ stored, liveMs, onStart }: { stored: WandererSave } & PanelProps) {
  const inSession = liveMs !== undefined
  const saveWorld = useStore((s) => s.saveWorld)
  // Mid-session, show the same preview the journey scene uses; it only changes when a whole tile is walked.
  const steps = Math.floor(((stored.carryMs ?? 0) + (liveMs ?? 0)) / MS_PER_TILE)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const save = useMemo(() => (liveMs === undefined ? stored : travel(stored, { id: 'live', creditedMs: liveMs }).save), [stored, steps])
  const region = regionFor(save)
  const dist = useMemo(() => distances(region, save.position), [region, save.position])

  const viewport = useRef<HTMLDivElement>(null)
  const terrain = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const veil = useRef<HTMLCanvasElement>(null)
  // Pinned per explored mask, so a re-run of the effect (StrictMode) still knows where the lift starts from.
  const liftFrom = useRef<{ to: string; from?: string }>(undefined)
  const [size, setSize] = useState<{ w: number; h: number }>()
  const [view, setView] = useState<View>()
  const [hover, setHover] = useState<string>()
  const [focus, setFocus] = useState<string>()
  const [controlsOpen, setControlsOpen] = useState(false) // only collapsible on touch/narrow screens, see styles.css
  const active = hover ?? focus
  // Choosing the stop after the destination: until then, picking a place on the map queues it instead of heading there.
  const [pickingNext, setPickingNext] = useState(false)
  const picking = pickingNext && !inSession && !!save.destination
  const ready = !!view // canvases only mount once the view exists
  const sizeRef = useRef(size)
  sizeRef.current = size
  const viewRef = useRef(view)
  viewRef.current = view
  const raf = useRef(0)
  const gesture = useRef({ moved: 0, pinch: 0, pointers: new Map<number, { x: number; y: number }>() })

  const isExplored = (p: { x: number; y: number }) => save.explored[tileIndex(p.x, p.y)] === '1'
  const target = region.pois.find((p) => p.id === save.destination)
  const ids = stopIds(save)
  const stops = ids.join()
  // Walking on from a stop: its own distances, with no spare time taken off.
  const onward = useMemo(
    () => new Map(region.pois.filter((p) => ids.includes(p.id)).map((p) => [p.id, { from: p, dist: distances(region, p) }])),
    [region, stops], // eslint-disable-line react-hooks/exhaustive-deps
  )
  /** The stop a place is, or would be, walked to from. None when that is where the traveler stands. */
  const before = (id: string) => {
    const i = ids.indexOf(id)
    const prev = picking && i !== 0 ? ids[0] : i >= 0 ? ids[i - 1] : inSession ? ids.at(-1) : undefined
    return prev === undefined ? undefined : onward.get(prev)
  }
  /** Reached earlier in the running session. */
  const isDone = (id: string) => inSession && !ids.includes(id) && stopIds(stored).includes(id)
  const eta = (steps: number) => Math.max(0, steps * MS_PER_TILE - (save.carryMs ?? 0))
  const nameOf = (p: PointOfInterest) => (isExplored(p) ? p.name : rumour(p.biome))
  const pois = region.pois.map((poi) => ({ poi, steps: dist[tileIndex(poi.x, poi.y)] }))
  const { exploredPct, reachedHere, places } = statsFor(save)
  const here = region.tiles[tileIndex(save.position.x, save.position.y)] as Biome
  const home = (s: { w: number; h: number }) =>
    centerOn(save.position.x * TILE + TILE / 2, save.position.y * TILE + TILE / 2, INITIAL_ZOOM, s.w, s.h, WORLD)
  const whole = (s: { w: number; h: number }) => centerOn(WORLD / 2, WORLD / 2, minZoom(s.w, s.h, WORLD), s.w, s.h, WORLD)
  const opening = (s: { w: number; h: number }) => (inSession || Math.min(s.w, s.h) >= ROOMY ? whole(s) : home(s))

  useEffect(() => {
    // A hidden map (0×0, e.g. inside a dialog that hasn't opened yet) would fit to zoom 0; wait for a real size.
    const ro = new ResizeObserver(([e]) => e.contentRect.width > 0 && e.contentRect.height > 0 && setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(viewport.current!)
    return () => ro.disconnect()
  }, [])
  // On a resize (or a phone turning sideways) keep the same spot in the middle, not the same top-left corner.
  const lastSize = useRef(size)
  useEffect(() => {
    const prev = lastSize.current
    lastSize.current = size
    if (!size) return
    setView((v) => {
      if (!v) return opening(size)
      if (!prev) return clampView(v, size.w, size.h, WORLD)
      const shifted = { ...v, x: v.x + (size.w - prev.w) / 2, y: v.y + (size.h - prev.h) / 2 }
      return clampView({ ...shifted, k: Math.max(shifted.k, minZoom(size.w, size.h, WORLD)) }, size.w, size.h, WORLD)
    })
  }, [size]) // eslint-disable-line react-hooks/exhaustive-deps

  // A new region opens on the traveler, not wherever the old one was being looked at.
  const regionIndex = save.region ?? 0
  const lastRegion = useRef(regionIndex)
  useEffect(() => {
    if (lastRegion.current === regionIndex) return
    lastRegion.current = regionIndex
    if (sizeRef.current) setView(opening(sizeRef.current))
  }, [regionIndex]) // eslint-disable-line react-hooks/exhaustive-deps

  // Pinching or scrolling zooms. In the dialog over a session a plain scroll is left alone, so the dialog can still scroll.
  // Chrome and Firefox report a trackpad pinch as ctrl+wheel; Safari sends its own gesture events.
  useEffect(() => {
    const el = viewport.current!
    const zoom = (factor: number, cx: number, cy: number) => {
      const s = sizeRef.current
      const r = el.getBoundingClientRect()
      if (s) setView((v) => v && zoomAt(v, factor, cx - r.left, cy - r.top, s.w, s.h, WORLD))
    }
    const onWheel = (e: WheelEvent) => {
      if (inSession && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      zoom(Math.exp(-Math.max(-20, Math.min(20, e.deltaY)) * 0.01), e.clientX, e.clientY)
    }
    let last = 1
    const onGestureStart = (e: Event) => {
      e.preventDefault()
      last = 1
    }
    const onGestureChange = (e: Event) => {
      e.preventDefault()
      const g = e as Event & { scale: number; clientX: number; clientY: number }
      zoom(g.scale / last, g.clientX, g.clientY)
      last = g.scale
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', onGestureStart)
    el.addEventListener('gesturechange', onGestureChange)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', onGestureStart)
      el.removeEventListener('gesturechange', onGestureChange)
    }
  }, [inSession])

  useEffect(() => {
    const ctx = terrain.current?.getContext('2d')
    if (!ctx) return
    drawTerrain(ctx, region, save.explored)
    // The live map during a session neither plays the lift nor moves the baseline: the world page does, afterwards.
    if (inSession) return
    if (liftFrom.current?.to !== save.explored) {
      liftFrom.current = { to: save.explored, from: lastShown.get(region.seed) }
      lastShown.set(region.seed, save.explored)
    }
    const before = liftFrom.current.from
    const v = veil.current
    const vctx = v?.getContext('2d')
    if (!v || !vctx || !before || before === save.explored || before.length !== save.explored.length || reducedMotion()) return
    // Lay the map as it was on top, then fade it: only newly explored tiles differ, so only their fog lifts.
    drawTerrain(vctx, region, before)
    const lift = v.animate([{ opacity: 1 }, { opacity: 0 }], { ...LIFT, easing: 'ease-out', fill: 'both' })
    return () => lift.cancel()
  }, [region, save.explored, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const routes = useMemo(() => {
    const out: { path: { x: number; y: number }[]; color: string; alpha: number }[] = []
    if (target) out.push({ path: routeFrom(region, save.position, target), color: '#ffcf74', alpha: 1 })
    for (const id of ids.slice(1)) {
      const from = before(id)?.from, to = onward.get(id)?.from
      if (from && to) out.push({ path: routeFrom(region, from, to), color: '#ffcf74', alpha: 0.55 })
    }
    const peek = region.pois.find((p) => p.id === active)
    if (peek && !ids.includes(peek.id) && !isDone(peek.id) && dist[tileIndex(peek.x, peek.y)] > 0) {
      out.push({ path: routeFrom(region, before(peek.id)?.from ?? save.position, peek), color: '#fff0c8', alpha: 0.7 })
    }
    return out
  }, [region, save.position, target, onward, active, dist, picking]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ctx = overlay.current?.getContext('2d')
    if (ctx) drawOverlay(ctx, save.position, routes, paletteFor(save).cloak)
  }, [routes, save.position, save.palette, save.journal, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // Eases the discrete jumps (buttons, keys, refocus); drags and pinches set the view directly and cancel any glide.
  const glide = (to: View) => {
    cancelAnimationFrame(raf.current)
    const from = viewRef.current
    if (!from || reducedMotion()) return setView(to)
    const t0 = performance.now()
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / GLIDE_MS)
      const e = 1 - (1 - p) ** 3
      setView({ k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e })
      if (p < 1) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const zoomBy = (f: number) => size && view && glide(zoomAt(view, f, size.w / 2, size.h / 2, size.w, size.h, WORLD))
  const panBy = (dx: number, dy: number) => size && view && glide(clampView({ ...view, x: view.x + dx, y: view.y + dy }, size.w, size.h, WORLD))

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (e.target instanceof Element && e.target.closest('.map-controls')) return
    const g = gesture.current
    cancelAnimationFrame(raf.current)
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (g.pointers.size === 1) g.moved = 0
    if (g.pointers.size === 2) {
      const [a, b] = [...g.pointers.values()]
      g.pinch = Math.hypot(a.x - b.x, a.y - b.y)
    }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current
    const prev = g.pointers.get(e.pointerId)
    const s = sizeRef.current
    if (!prev || !s) return
    // The button came up where we couldn't see it (outside the map, or a context menu): the drag is over.
    if (e.pointerType === 'mouse' && e.buttons === 0) return onPointerEnd(e)
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (g.pointers.size === 1) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y
      g.moved += Math.abs(dx) + Math.abs(dy)
      // Capture only once it's a drag, so a plain click still reaches the marker underneath.
      if (g.moved > 5) {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
        setView((v) => v && clampView({ ...v, x: v.x + dx, y: v.y + dy }, s.w, s.h, WORLD))
      }
    } else if (g.pointers.size === 2) {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
      const [a, b] = [...g.pointers.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      const r = e.currentTarget.getBoundingClientRect()
      // Read the ratio now: the updater may run after g.pinch has moved on.
      const f = g.pinch ? d / g.pinch : 1
      const cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top
      if (f !== 1) setView((v) => v && zoomAt(v, f, cx, cy, s.w, s.h, WORLD))
      g.pinch = d
      g.moved += 10
    }
  }
  const onPointerEnd = (e: React.PointerEvent) => {
    gesture.current.pointers.delete(e.pointerId)
    gesture.current.pinch = 0
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && picking) return setPickingNext(false)
    // Leave Ctrl/Cmd + and − to the browser's own page zoom.
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return
    const keys: Record<string, () => unknown> = {
      '+': () => zoomBy(1.4), '=': () => zoomBy(1.4), '-': () => zoomBy(1 / 1.4),
      ArrowLeft: () => panBy(PAN_STEP, 0), ArrowRight: () => panBy(-PAN_STEP, 0),
      ArrowUp: () => panBy(0, PAN_STEP), ArrowDown: () => panBy(0, -PAN_STEP),
    }
    if (keys[e.key]) {
      e.preventDefault()
      keys[e.key]()
    }
  }

  const tip = pois.find((p) => p.poi.id === active)
  const tipFrom = tip && before(tip.poi.id)
  const pos = (p: { x: number; y: number }) =>
    view && { left: view.x + (p.x + 0.5) * TILE * view.k, top: view.y + (p.y + 0.5) * TILE * view.k }

  const labels = view && size && placeLabels(
    pois.filter((p) => isExplored(p.poi)).map(({ poi }) => ({ id: poi.id, name: poi.name, first: poi.id === save.destination, ...pos(poi)! })),
    { ...size, top: inSession || size.w >= ROOMY ? 0 : 60 }, // under the page's heading
  )

  return (
    <div className="wanderer">
      {inSession ? (
        <p className="map-live" aria-live="polite">
          {target
            ? `Heading to ${nameOf(target)}${save.next ? `, then ${nextDestinationName(save)}` : ''}. ${cap(press())} a place to add a stop.`
            : `Your traveler has arrived. ${cap(press())} a place to walk on.`}
        </p>
      ) : (
        <div className="map-side">
          <div className="map-head">
            <h1>{region.name}</h1>
            <p>{exploredPct}%<span> explored</span></p>
          </div>
          <div className="map-status">
            {canStart(save) ? (
              <>
                <h2>{picking ? 'And after that?' : 'Next stop'}</h2>
                <p className="map-stop" aria-live="polite">
                  {picking
                    ? `Pick where to go after ${destinationName(save)}.`
                    : <>{cap(destinationName(save) ?? '')}<span>{target && (eta(dist[tileIndex(target.x, target.y)]) ? `${duration(eta(dist[tileIndex(target.x, target.y)]))} on foot` : 'Your saved time covers the walk')}{save.next && `, then ${nextDestinationName(save)}`}</span></>}
                </p>
                {/* One button throughout, so the keyboard stays on it as its meaning changes. */}
                <button
                  className="map-next"
                  onClick={() => (picking ? setPickingNext(false) : save.next ? saveWorld(WORLD_ID, setNext(save, undefined)) : setPickingNext(true))}
                >
                  {picking ? 'Cancel' : save.next ? 'Drop second stop' : 'Add a stop'}
                </button>
                {!picking && onStart && <button className="ember" onClick={onStart}>Start session</button>}
              </>
            ) : (
              <>
                <h2>Where to?</h2>
                <p className="map-stop">{cap(`${press()} a place on the map to head there.`)}</p>
              </>
            )}
          </div>
          {canMoveOn(stored) ? (
            <MoveOn onConfirm={() => saveWorld(WORLD_ID, moveOn(stored))} />
          ) : reachedHere > 0 && (
            <p className="meta">The road to a new region opens at {MOVE_ON_PCT}% explored, or once you reach all {places} places ({reachedHere} so far).</p>
          )}
          <p className="meta map-hint">
            Your traveler waits {BIOME_NAMES[here]}. Drag to look around, {press() === 'tap' ? 'pinch' : 'scroll'} to zoom, or {press()} a place to head there.
          </p>
        </div>
      )}
      <div
        id={MAP_ID}
        ref={viewport}
        className="map-viewport"
        tabIndex={0}
        role="group"
        aria-label="Map of the region. Arrow keys move the view, plus and minus zoom. Tab to reach the places."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onLostPointerCapture={onPointerEnd}
        onKeyDown={onKeyDown}
      >
        {view && (
          <div className="map-stage" style={{ width: WORLD, height: WORLD, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
            <canvas ref={terrain} width={WORLD} height={WORLD} aria-hidden="true" />
            <canvas ref={veil} width={WORLD} height={WORLD} aria-hidden="true" className="map-veil" />
            <canvas ref={overlay} width={WORLD} height={WORLD} aria-hidden="true" />
          </div>
        )}

        {view && size && pois.map(({ poi, steps }) => {
          const known = isExplored(poi)
          const isTarget = save.destination === poi.id
          const isNext = ids.indexOf(poi.id) > 0
          const prev = before(poi.id)
          const away = isDone(poi.id) ? 'reached this session'
            : prev ? `${save.next === poi.id ? 'next stop, ' : isNext ? 'later stop, ' : ''}about ${duration(prev.dist[tileIndex(poi.x, poi.y)] * MS_PER_TILE)} on from ${cap(nameOf(prev.from))}`
            : eta(steps) ? `about ${duration(eta(steps))}` : 'covered by your saved time'
          const name = cap(nameOf(poi))
          return (
            <button
              key={poi.id}
              className={`poi ${known ? 'known' : 'rumour'}${isTarget ? ' is-target' : ''}${isNext ? ' is-next' : ''}`}
              style={pos(poi)}
              // Where you stand stays focusable (aria-disabled), so keyboard users can find it too.
              disabled={steps < 0}
              aria-disabled={steps === 0 || undefined}
              aria-pressed={inSession ? isTarget || isNext : picking ? isNext : isTarget}
              aria-label={steps > 0 ? `${name}, ${away}` : steps === 0 ? `${name}, you are here` : `${name}, out of reach`}
              onClick={(e) => {
                // A keyboard click (detail 0) is never the tail of a drag.
                if (steps <= 0 || (e.detail !== 0 && gesture.current.moved > 5)) return
                if (inSession) return saveWorld(WORLD_ID, toggleStop(stored, save, poi.id))
                if (!picking) return saveWorld(WORLD_ID, setDestination(save, isTarget ? undefined : poi.id))
                if (isTarget) return
                saveWorld(WORLD_ID, setNext(save, poi.id))
                setPickingNext(false)
              }}
              // Mouse only: a tap would leave the preview stuck on until the next tap elsewhere.
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(poi.id)}
              onPointerLeave={() => setHover(undefined)}
              onFocus={() => {
                setFocus(poi.id)
                const { left, top } = pos(poi)!
                if (left < 20 || top < 20 || left > size.w - 20 || top > size.h - 20) {
                  glide(centerOn(poi.x * TILE + TILE / 2, poi.y * TILE + TILE / 2, view.k, size.w, size.h, WORLD))
                }
              }}
              onBlur={() => setFocus(undefined)}
            >
              <span className="poi-dot" aria-hidden="true" />
              {labels?.has(poi.id) && <span className={`poi-label ${labels.get(poi.id)}`} aria-hidden="true">{poi.name}</span>}
            </button>
          )
        })}

        {tip && size && view && tip.steps > 0 && (
          <div
            className={`map-tip${pos(tip.poi)!.top < TIP_ROOM ? ' below' : ''}`}
            style={{ ...pos(tip.poi), left: Math.min(size.w - TIP_HALF, Math.max(TIP_HALF, pos(tip.poi)!.left)) }}
            aria-hidden="true"
          >
            <strong>{cap(nameOf(tip.poi))}{!isExplored(tip.poi) && '…'}</strong>
            {isExplored(tip.poi) && <span className="prose">{tale(tip.poi.type, tip.poi.id, region.character)}</span>}
            {!isDone(tip.poi.id) && (
              <span>
                {tipFrom ? `${duration(tipFrom.dist[tileIndex(tip.poi.x, tip.poi.y)] * MS_PER_TILE)} on from ${tipFrom.from.id === ids[0] ? 'the first stop' : 'the stop before'}`
                  : eta(tip.steps) ? `${duration(eta(tip.steps))} away` : 'Covered by your saved time'}
              </span>
            )}
            <span className="meta">
              {inSession ? (isDone(tip.poi.id) ? 'Reached this session' : save.destination === tip.poi.id ? 'Heading here' : cap(`${press()} to ${ids.includes(tip.poi.id) ? 'drop this stop' : 'add this stop'}`))
                : picking ? (tip.poi.id === save.destination ? 'Heading here first' : cap(`${press()} to go here next`))
                : ids.indexOf(tip.poi.id) > 0 ? `${save.next === tip.poi.id ? 'Second' : 'Later'} stop, ${press()} to go here first`
                : save.destination === tip.poi.id ? `Heading here, ${press()} to clear` : cap(`${press()} to head there`)}
            </span>
          </div>
        )}

        <div className="map-controls" data-open={controlsOpen}>
          <button
            className="map-controls-toggle"
            aria-label={controlsOpen ? 'Hide map controls' : 'Show map controls'}
            aria-expanded={controlsOpen}
            onClick={() => setControlsOpen((o) => !o)}
          >
            <svg viewBox="0 0 9 9" width="18" height="18" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true" style={{ transform: controlsOpen ? 'rotate(180deg)' : undefined }}>
              <path d="M0 2h2v1h1v1h1v1h1v-1h1v-1h1v-1h2v1h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-1h-1z" />
            </svg>
          </button>
          <button aria-label="Zoom in" onClick={() => zoomBy(1.4)}>+</button>
          <button aria-label="Zoom out" onClick={() => zoomBy(1 / 1.4)}>−</button>
          <button aria-label="Centre on your traveler" onClick={() => size && glide(home(size))}>
            <svg viewBox="0 0 9 9" width="18" height="18" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
              <path d="M2 0h5v1h-5zM1 1h1v1h-1zM7 1h1v1h-1zM0 2h1v5h-1zM8 2h1v5h-1zM1 7h1v1h-1zM7 7h1v1h-1zM2 8h5v1h-5zM3 3h3v3h-3z" />
            </svg>
          </button>
          <button aria-label="Show the whole map" onClick={() => size && glide(whole(size))}>
            <svg viewBox="0 0 9 9" width="18" height="18" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
              <path d="M0 0h3v1h-2v2h-1zM6 0h3v3h-1v-2h-2zM0 6h1v2h2v1h-3zM8 6h1v3h-3v-1h2z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}

/** The road onward. Two steps, because there is no way back to the region being left. */
function MoveOn({ onConfirm }: { onConfirm: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <div className="map-onward">
      <h2>The road onward</h2>
      <p className="prose">{asking ? "You won't come back to this region. Your journal and keepsakes come with you." : 'You know this region well enough to move on.'}</p>
      {asking ? (
        <div className="pair">
          <button onClick={() => setAsking(false)}>Stay</button>
          <button className="ember" onClick={onConfirm}>Move on</button>
        </div>
      ) : (
        <button onClick={() => setAsking(true)}>Move on</button>
      )}
    </div>
  )
}
