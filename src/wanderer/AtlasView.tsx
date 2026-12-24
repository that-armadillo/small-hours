import { useEffect, useMemo, useRef } from 'react'
import { useStore } from '../store'
import { type AtlasRegion, atlas, describeCharacter } from './atlas'
import { MINI_WORLD, drawMiniMap } from './mapRender'
import { KEEPSAKES } from './rewards'
import { isSave, regionFor } from './save'

const WORLD_ID = 'wanderer'

function MiniMap({ worldSeed, region }: { worldSeed: number; region: AtlasRegion }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const generated = useMemo(
    () => regionFor({ seed: worldSeed, version: region.version, region: region.index }),
    [worldSeed, region.version, region.index],
  )
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    drawMiniMap(ctx, generated, {
      explored: region.explored,
      reachedIds: region.reachedIds,
      position: region.position,
    })
  }, [generated, region.explored, region.reachedIds, region.position])
  return <canvas ref={ref} className="atlas-map" width={MINI_WORLD} height={MINI_WORLD} aria-hidden="true" />
}

/** Every region the traveler has walked, read from the save. Nothing here is stored or changes progress. */
export function WandererAtlas() {
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  if (!isSave(raw)) return <p className="prose">No regions yet. Your first journey starts on the map.</p>
  const regions = atlas(raw)
  return (
    <>
      <h1>Region atlas</h1>
      <p className="prose">
        {regions.length === 1
          ? 'Every region you walk is kept here. Explore half of this one, or reach all its places, and the road onward opens.'
          : `${regions.length} regions walked so far.`}
      </p>
      <ol className="atlas" reversed>
        {regions.map((r) => (
          <li key={r.index}>
            <MiniMap worldSeed={raw.seed} region={r} />
            <div>
              <h2 className={r.current ? 'is-lit' : undefined}>{r.current ? 'You are here' : `Region ${r.index + 1}`}</h2>
              <h3>{r.name}</h3>
              <p className="prose">{describeCharacter(r.character)}</p>
              <p className="meta">{r.pct}% explored, {r.found} of {r.places} places spotted, {r.reached} reached</p>
              <p className="meta">{r.keepsakes.length ? `Keepsakes: ${r.keepsakes.map((t) => KEEPSAKES[t]).join(', ')}` : 'No keepsakes yet'}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  )
}
