import { BackArrow } from '../components'
import type { WorldDefinition } from '../worlds'

/** A world's map, filling the window. */
export function WorldMap({ world, onStart, onBack }: { world: WorldDefinition; onStart: () => void; onBack: () => void }) {
  return (
    <main className="map-page fade-in">
      <button className="text back" onClick={onBack}><BackArrow />Camp</button>
      {world.Panel && <world.Panel onStart={onStart} />}
    </main>
  )
}
