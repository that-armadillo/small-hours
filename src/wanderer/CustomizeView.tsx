import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { PALETTES, type Palette, paletteById, paletteFor, unlockedPalettes } from './cosmetics'
import { Biome } from './generate'
import { isSave } from './save'
import { drawTraveler } from './sprite'

const WORLD_ID = 'wanderer'

const LAND: Partial<Record<Biome, string>> = {
  [Biome.Grass]: 'the grasslands',
  [Biome.Forest]: 'the forest',
  [Biome.Hills]: 'the hills',
}

const hint = (p: Palette) => `Reach a place in ${p.biome === undefined ? 'new lands' : LAND[p.biome]} to unlock`

/** Idle traveler on a canvas, scaled up crisply. */
function Traveler({ palette, px, label }: { palette: Palette; px: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) drawTraveler(ref.current, palette, px)
  }, [palette, px])
  return <canvas ref={ref} className="traveler-canvas" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
}

/** Cloak wardrobe: a preview and a modal picker. Colours only; locked ones say how to unlock them. */
export function WandererCustomize() {
  const raw = useStore((s) => s.worldSaves[WORLD_ID])
  const saveWorld = useStore((s) => s.saveWorld)
  const dialog = useRef<HTMLDialogElement>(null)
  const [isOpen, setOpen] = useState(false)
  const [focused, setFocused] = useState<string>()
  useEffect(() => {
    if (isOpen && !dialog.current?.open) dialog.current?.showModal()
  }, [isOpen])
  if (!isSave(raw)) return <p className="muted">Your traveler will appear here once the map is drawn.</p>
  const open = new Set(unlockedPalettes(raw.journal).map((p) => p.id))
  const current = paletteFor(raw)
  const shown = focused ? paletteById(focused) : current
  const hovered = focused && !open.has(focused) ? paletteById(focused) : undefined

  return (
    <div className="customize">
      <div className="wardrobe-summary">
        <Traveler palette={current} px={4} label={`Your traveler in the ${current.name} cloak`} />
        <div>
          <p className="customize-label">Cloak: {current.name}</p>
          <button className="text" onClick={() => setOpen(true)}>Change cloak <span aria-hidden="true">→</span></button>
        </div>
      </div>
      <p className="muted small">A new colour appears the first time you reach a new kind of land.</p>
      {isOpen && (
        <dialog
          ref={dialog}
          className="dialog wardrobe"
          aria-labelledby="wardrobe-title"
          onClose={() => { setOpen(false); setFocused(undefined) }}
          onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        >
          <div className="wardrobe-body">
            <h2 id="wardrobe-title">Cloak</h2>
            <div className="wardrobe-grid">
              <div className="wardrobe-preview">
                <Traveler palette={shown} px={10} label={`Preview: ${shown.name} cloak`} />
                <p className="small">{shown.name}</p>
              </div>
              <div>
                <div
                  className="slots"
                  role="radiogroup"
                  aria-label="Cloak colour"
                  onKeyDown={(e) => {
                    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
                    if (!step) return
                    const slots = [...e.currentTarget.querySelectorAll<HTMLElement>('.slot')]
                    slots[(slots.indexOf(document.activeElement as HTMLElement) + step + slots.length) % slots.length]?.focus()
                    e.preventDefault()
                  }}
                >
                  {PALETTES.map((p) => {
                    const locked = !open.has(p.id)
                    return (
                      <button
                        key={p.id}
                        role="radio"
                        className="slot"
                        aria-checked={current.id === p.id}
                        aria-disabled={locked || undefined}
                        aria-label={locked ? `${p.name}, locked. ${hint(p)}` : p.name}
                        onClick={() => (locked ? setFocused(p.id) : saveWorld(WORLD_ID, { ...raw, palette: p.id }))}
                        onMouseEnter={() => setFocused(p.id)}
                        onMouseLeave={() => setFocused(undefined)}
                        onFocus={() => setFocused(p.id)}
                        onBlur={() => setFocused(undefined)}
                      >
                        <span className="swatch" style={{ background: `linear-gradient(#${p.cloak[2].toString(16).padStart(6, '0')} 0 33%, #${p.cloak[1].toString(16).padStart(6, '0')} 33% 66%, #${p.cloak[0].toString(16).padStart(6, '0')} 66%)` }} aria-hidden="true" />
                        <span>{p.name}</span>
                        {locked && (
                          <svg className="lock" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect x="3" y="7" width="10" height="7" rx="2" />
                            <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
                          </svg>
                        )}
                      </button>
                    )
                  })}
                </div>
                <p className="muted small slot-hint" aria-live="polite">{hovered ? hint(hovered) : 'Locked cloaks open up as you reach new kinds of land.'}</p>
              </div>
            </div>
            <div className="actions"><button className="primary" autoFocus onClick={() => dialog.current?.close()}>Done</button></div>
          </div>
        </dialog>
      )}
    </div>
  )
}
