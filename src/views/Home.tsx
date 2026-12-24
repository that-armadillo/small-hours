import { type ReactNode, useEffect } from 'react'
import { duration, useCategoryName } from '../components'
import { describeStart, sameAsLast } from '../quickStart'
import type { Stage } from '../sky'
import { useStore } from '../store'
import { useSky } from '../useSky'
import { startAllowed, warmScene, worlds } from '../worlds'

const HEADLINE: Record<Stage, string> = {
  dawn: "First light, fire's still warm.",
  day: 'Good walking weather.',
  dusk: "The light's going gold.",
  lastLight: 'Last light. Pull up a log.',
  night: "The fire's lit.",
  smallHours: 'These are the small hours.',
  paling: 'Nearly morning.',
}

const upperFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

interface Props {
  /** The app's top bar, laid over the camp. */
  bar: ReactNode
  onMap: (worldId: string) => void
  onStart: (worldId: string) => void
}

/** Home is the camp: how far there is to go, one way to begin, and the camp's own things to open. */
export function Home({ bar, onMap, onStart }: Props) {
  const sessions = useStore((s) => s.sessions)
  const saves = useStore((s) => s.worldSaves)
  const categories = useStore((s) => s.categories)
  const startSession = useStore((s) => s.startSession)
  const categoryName = useCategoryName()
  const { stage } = useSky()

  // The world played most recently, or the first that can be played.
  const lastWorldId = sessions.filter((s) => s.worldId).at(-1)?.worldId
  const world = worlds.find((w) => w.playable && w.id === lastWorldId) ?? worlds.find((w) => w.playable)!
  const save = saves[world.id]
  const ready = startAllowed(world, save)
  const destination = world.destinationName?.(save)
  const left = world.suggestedMs?.(save)
  // Skips the Start screen: last time's activity and length, toward the destination that is set now.
  const quick = sameAsLast(world.id, { allowed: ready, goalMs: left }, sessions, categories)
  // A start is one click away here, so fetch the scene now.
  useEffect(() => {
    if (ready) warmScene(world)
  }, [ready, world])

  const Camp = world.Camp!
  return (
    <main className="home fade-in">
      <Camp kind="home">
        {bar}
        <div className="headline">
          <h1>{HEADLINE[stage]}</h1>
          <p>
            {ready && destination
              ? `${upperFirst(destination)} is ${left ? duration(left) : 'a step'} away.`
              : sessions.length
                ? 'Where to next? Pick a place on the map.'
                : 'Every minute you spend is a step for your traveler. Pick a place on the map to set out.'}
          </p>
        </div>
        <div className="signpost">
          <button className="ember" onClick={() => (ready ? onStart(world.id) : onMap(world.id))}>
            {ready ? 'Start session' : (world.startBlockedHint ?? 'Open the map')}
          </button>
          {quick && (
            <button className="plank" title={describeStart(quick, categoryName)} onClick={() => startSession(quick)}>
              <span className="wide-only">Same as last time</span>
              <span className="tall-only">Same again: {describeStart(quick, categoryName)}</span>
            </button>
          )}
        </div>
      </Camp>
    </main>
  )
}
