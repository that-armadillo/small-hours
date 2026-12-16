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
  if (!isSave(raw)) return <p className="muted">No regions yet. Your first journey starts on the map.</p>
  const regions = atlas(raw)
  return (
    <>
      <h2 className="atlas-title">Region atlas</h2>
      <p className="muted">
        {regions.length === 1
          ? 'Every region you walk will be kept here. Explore half of this one and the road onward opens.'
          : `${regions.length} regions walked so far.`}
      </p>
      <ol className="atlas" reversed>
        {regions.map((r) => (
          <li key={r.index} className={`card atlas-region${r.current ? ' is-current' : ''}`}>
            <div className="atlas-top">
              <MiniMap worldSeed={raw.seed} region={r} />
              <div className="atlas-head">
                <span className="eyebrow">{r.current ? 'You are here' : `Region ${r.index + 1}`}</span>
                <h3>{r.name}</h3>
                <span className="muted small">{describeCharacter(r.character)}</span>
              </div>
            </div>
            <ul className="banner-stats atlas-stats" aria-label={`${r.name} in numbers`}>
              <li><strong>{r.pct}%</strong><span>explored</span></li>
              <li><strong>{r.found}/{r.places}</strong><span>places spotted</span></li>
              <li><strong>{r.reached}</strong><span>reached</span></li>
            </ul>
            <p className="small atlas-keepsakes">
              <span className="muted">Keepsakes found here: </span>
              {r.keepsakes.length ? r.keepsakes.map((t) => KEEPSAKES[t]).join(', ') : <span className="muted">none yet</span>}
            </p>
          </li>
        ))}
      </ol>
    </>
  )
}
