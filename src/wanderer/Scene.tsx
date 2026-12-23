import { useEffect, useMemo, useRef, useState } from 'react'
import { Bar, duration } from '../components'
import { useReducedMotion } from '../motion'
import { useStore } from '../store'
import type { SceneProps } from '../worlds'
import type { Scene, SceneState } from './pixiScene'
import { MS_PER_TILE, isSave, regionFor } from './save'
import { notifyIfHidden } from '../notify'
import { SOUND_ON } from '../prefs'
import { type Soundscape, chime, createSoundscape } from './audio'
import { CAMP_AFTER_MS } from './atmosphere'
import { paletteFor } from './cosmetics'
import { Biome, type PointOfInterest } from './generate'
import { tale } from './lore'
import { previewJourney, rumour } from './travel'

const ARRIVAL_CARD_MS = 9000

let pixi: Promise<typeof import('./pixiScene')> | undefined
/**
 * Starts fetching PixiJS ahead of a session (from the Start screen or Home), so the scene is ready when it opens.
 * A function declaration, not a const: worlds.tsx reads it while this module may still be loading (import cycle).
 */
export function preloadScene() {
  pixi ??= import('./pixiScene').catch((e) => {
    pixi = undefined // let a later attempt retry
    throw e
  })
  return pixi
}
const BIOME_NAMES: Record<number, string> = { [Biome.Grass]: 'grass', [Biome.Forest]: 'forest', [Biome.Hills]: 'hills', [Biome.Water]: 'grass' }

export function WandererScene({ session, elapsedMs, paused, immersive, hud }: SceneProps) {
  const raw = useStore((s) => s.worldSaves[session.worldId])
  const save = isSave(raw) ? raw : undefined
  const carry = save?.carryMs ?? 0
  const steps = Math.floor((carry + elapsedMs) / MS_PER_TILE)
  // Only changes when a whole tile is walked; the bar below fills the gaps between tiles.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const journey = useMemo(() => save && previewJourney(save, elapsedMs), [save, steps])

  const reduced = useReducedMotion()
  const walking = !!journey?.destination && !journey.arrived
  const state: SceneState = {
    biome: journey?.biome ?? Biome.Grass,
    mode: paused ? 'rest' : walking ? 'walk' : journey?.arrived ? 'stand' : 'stroll',
    arrived: !!journey?.arrived,
    landmark: journey?.destination?.type,
    palette: save && paletteFor(save).id,
    reduced,
  }

  const volume = useStore((s) => s.prefs.volume)
  const alerts = useStore((s) => s.prefs.arrivalAlert)
  const soundscape = useRef<Soundscape>(undefined)
  useEffect(() => {
    const s = (soundscape.current = createSoundscape())
    return () => {
      s.destroy()
      soundscape.current = undefined
    }
  }, [])
  const [camping, setCamping] = useState(false)
  useEffect(() => {
    if (state.mode !== 'rest') {
      setCamping(false)
      return
    }
    const id = setTimeout(() => setCamping(true), CAMP_AFTER_MS)
    return () => clearTimeout(id)
  }, [state.mode])
  useEffect(() => {
    soundscape.current?.update({ volume, biome: state.biome, mode: state.mode, nearWater: !!journey?.nearWater, camping })
  }, [volume, state.biome, state.mode, journey?.nearWater, camping]) // eslint-disable-line react-hooks/exhaustive-deps
  // Counted, not read from `arrived`: with a stop queued the traveler sets off again, which a throttled tab could miss.
  const arrivals = journey?.arrivals ?? 0
  const seenArrivals = useRef(arrivals)
  // The arrival card shows when the traveler gets there during this session, then gives the scene back.
  const [arrivalCard, setArrivalCard] = useState<PointOfInterest>()
  useEffect(() => {
    const place = journey?.reached
    if (arrivals > seenArrivals.current && place && save) {
      // An opted-in "Until I arrive" alert chimes even with the scene's sound off; otherwise the scene's own chime plays.
      // It is for the place the session was started for, not for a stop queued after it.
      if (alerts && session.untilArrival && seenArrivals.current === 0) {
        chime(volume.master || SOUND_ON)
        const first = regionFor(save).pois.find((p) => p.id === save.destination) ?? place
        void notifyIfHidden(`You reached ${first.name}`, tale(first.type, first.id, regionFor(save).character), session.id)
      } else soundscape.current?.arrive()
      setArrivalCard(place)
    }
    seenArrivals.current = arrivals
  }, [arrivals]) // eslint-disable-line react-hooks/exhaustive-deps
  // Its own effect, so a re-run (StrictMode, a re-render) re-arms the timer instead of leaving the card up.
  useEffect(() => {
    if (!arrivalCard) return
    const id = setTimeout(() => setArrivalCard(undefined), ARRIVAL_CARD_MS)
    return () => clearTimeout(id)
  }, [arrivalCard])

  // One soft bell when the planned time is up. Not on a reload of a session that was already past it.
  // With alerts on, a chosen length chimes and notifies like an arrival does; "Until I arrive" has its own alert above.
  const planReached = session.plannedMs !== undefined && elapsedMs >= session.plannedMs
  const wasReached = useRef(planReached)
  useEffect(() => {
    if (planReached && !wasReached.current) {
      if (alerts && !session.untilArrival) {
        chime(volume.master || SOUND_ON)
        void notifyIfHidden(`Your ${duration(session.plannedMs ?? 0)} is up`, 'Keep going as long as you like, or end the session when you are ready.', session.id)
      } else soundscape.current?.bell()
    }
    wasReached.current = planReached
  }, [planReached]) // eslint-disable-line react-hooks/exhaustive-deps

  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<Scene>(undefined)
  const latest = useRef(state)
  latest.current = state

  useEffect(() => {
    let dead = false
    // PixiJS is loaded on demand so the rest of the app doesn't pay for it. Until it is ready (or if it fails)
    // the CSS backdrop, tinted for the biome underfoot, stands in for it.
    preloadScene()
      .then((m) => (dead || !host.current ? undefined : m.createScene(host.current, () => soundscape.current?.step())))
      .then((s) => {
        if (!s) return
        if (dead) return s.destroy()
        scene.current = s
        s.set(latest.current)
      })
      .catch(() => {})
    return () => {
      dead = true
      scene.current?.destroy()
      scene.current = undefined
    }
  }, [])

  useEffect(() => {
    scene.current?.set(state)
  }, [state.biome, state.mode, state.arrived, state.landmark, state.palette, state.reduced]) // eslint-disable-line react-hooks/exhaustive-deps

  const frac = walking ? ((carry + elapsedMs) % MS_PER_TILE) / MS_PER_TILE : 0
  const progress = journey?.arrived ? 1 : journey?.totalSteps ? Math.min(1, (journey.stepsTaken + frac) / journey.totalSteps) : 0
  // The ring on the timer is this session; the bar is the whole trip. Say plainly how they relate.
  const toGoMs = journey?.totalSteps ? Math.max(0, journey.totalSteps - journey.stepsTaken - frac) * MS_PER_TILE : 0
  const sessionLeftMs = session.plannedMs === undefined ? undefined : Math.max(0, session.plannedMs - elapsedMs)
  const toGo = `${duration(toGoMs)} of walking to go` + (sessionLeftMs !== undefined && toGoMs > sessionLeftMs ? ', more than this session' : '')
  const name = journey?.destination?.known ? journey.destination.name : journey?.destination ? rumour(journey.destination.biome) : 'somewhere unexplored'

  return (
    <>
      <div className="scene" data-biome={BIOME_NAMES[state.biome]} aria-hidden="true" ref={host} />
      {arrivalCard && save && (
        <div className="arrival-card" role="status">
          <span className="eyebrow">You reached</span>
          <strong>{arrivalCard.name}</strong>
          <span className="muted">{tale(arrivalCard.type, arrivalCard.id, regionFor(save).character)}</span>
        </div>
      )}
      {!immersive && (journey?.destination || hud) && (
        <div className="hud">
          {journey?.destination && (
            <>
              <p className="hud-note" aria-live={arrivalCard ? undefined : 'polite'}>{journey.arrived ? `You reached ${name}.` : `Heading for ${name}`}{journey.next && (journey.arrived ? ` Next: ${journey.next}.` : `, then ${journey.next}`)}</p>
              {!journey.arrived && (
                <>
                  <Bar label="Trip" value={progress} max={1} valueText={toGo} />
                  <p className="hud-note hud-eta">{toGo}</p>
                </>
              )}
            </>
          )}
          {hud}
        </div>
      )}
    </>
  )
}
