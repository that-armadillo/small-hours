import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { AddCategory } from '../components'
import { exportFilename, exportSave, parseSave, type SaveData } from '../saveFile'
import { useStore } from '../store'

const HOLD_MS = 3000

export function Settings() {
  const categories = useStore((s) => s.categories)
  const renameCategory = useStore((s) => s.renameCategory)
  const moveCategory = useStore((s) => s.moveCategory)
  const sound = useStore((s) => s.sound)
  const setSound = useStore((s) => s.setSound)
  const [confirming, setConfirming] = useState(false)
  const [editing, setEditing] = useState(false)
  const listRef = useRef<HTMLUListElement>(null)
  const [drag, setDrag] = useState<{ id: string; from: number; slot: number }>()
  const dragRef = useRef(drag)
  dragRef.current = drag

  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      // Slot = how many rows' midpoints sit above the pointer (0 = before the first row).
      const slot = [...(listRef.current?.children ?? [])].filter((li) => {
        const r = li.getBoundingClientRect()
        return e.clientY > r.top + r.height / 2
      }).length
      setDrag((d) => d && { ...d, slot })
    }
    const end = () => {
      const d = dragRef.current
      if (d) moveCategory(d.id, d.slot > d.from ? d.slot - 1 : d.slot)
      setDrag(undefined)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [drag?.id, moveCategory]) // rebind only when a drag starts or ends, not on every slot change

  // Show the drop line only where dropping would actually change the order.
  const showLine = drag && drag.slot !== drag.from && drag.slot !== drag.from + 1
  const lineClass = (i: number) =>
    showLine ? (drag.slot === i ? 'drop-before' : drag.slot === categories.length && i === categories.length - 1 ? 'drop-after' : '') : ''

  return (
    <div className="settings-cards">
      <section className="card wide">
        <div className="section-head">
          <h2 className="eyebrow">Activity categories</h2>
          <button className="text" aria-pressed={editing} onClick={() => setEditing(!editing)}>
            {editing ? 'Done' : 'Edit'}
          </button>
        </div>
        <p className="muted small">Every category counts equally. Rename and reorder them to fit your life.</p>
        {!editing && (
          <ul className="chips">
            {categories.map((c) => <li key={c.id} className="chip">{c.name}</li>)}
          </ul>
        )}
        {editing && (
          <>
            <ul className={`category-list ${drag ? 'is-sorting' : ''}`} ref={listRef}>
              {categories.map((c, i) => (
                <li key={c.id} className={`${drag?.id === c.id ? 'is-dragging' : ''} ${lineClass(i)}`}>
                  <button
                    className="grip"
                    aria-label={`Reorder ${c.name}. Drag, or use the arrow keys.`}
                    onPointerDown={(e) => {
                      e.preventDefault()
                      setDrag({ id: c.id, from: i, slot: i })
                    }}
                    onKeyDown={(e) => {
                      const delta = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
                      if (!delta) return
                      e.preventDefault()
                      moveCategory(c.id, i + delta)
                    }}
                  >
                    <svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true">
                      {[3, 9].flatMap((x) => [3, 9, 15].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="currentColor" />))}
                    </svg>
                  </button>
                  <input
                    aria-label={`Rename ${c.name}`}
                    defaultValue={c.name}
                    onBlur={(e) => {
                      const name = e.target.value.trim()
                      if (name) renameCategory(c.id, name)
                      else e.target.value = c.name
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                </li>
              ))}
            </ul>
            <AddCategory />
          </>
        )}
      </section>

      <section className="card">
        <h2 className="eyebrow">Sound</h2>
        <label>
          <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> Quiet sounds in the journey scene
        </label>
        <p className="muted small">Soft wind, footsteps and a chime on arrival. Off by default; it never changes your progress.</p>
      </section>

      <section className="card">
        <h2 className="eyebrow">Data</h2>
        <SaveFile />
        <button className="danger" onClick={() => setConfirming(true)}>Reset all progress…</button>
        {confirming && <ResetDialog onClose={() => setConfirming(false)} />}
      </section>
    </div>
  )
}

function ResetDialog({ onClose }: { onClose: () => void }) {
  const resetAll = useStore((s) => s.resetAll)
  const ref = useRef<HTMLDialogElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [holding, setHolding] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
    return () => clearTimeout(timer.current)
  }, [])

  const startHold = () => {
    if (holding || done) return
    setHolding(true)
    timer.current = setTimeout(() => {
      resetAll()
      setDone(true)
      setHolding(false)
    }, HOLD_MS)
  }
  const cancelHold = () => {
    clearTimeout(timer.current)
    setHolding(false)
  }

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="reset-title" onClose={onClose}>
      <h2 id="reset-title">{done ? 'Progress reset' : 'Reset all progress?'}</h2>
      {done ? (
        <>
          <p>Everything has been cleared. A fresh start.</p>
          <div className="actions"><button className="primary" autoFocus onClick={onClose}>Close</button></div>
        </>
      ) : (
        <>
          <p>This permanently erases every session, your categories, any session in progress and your worlds' maps. It can't be undone.</p>
          <div className="actions">
            <button autoFocus onClick={onClose}>Cancel</button>
            <button
              className={`hold ${holding ? 'is-holding' : ''}`}
              style={{ '--hold-ms': `${HOLD_MS}ms` } as CSSProperties}
              onPointerDown={startHold}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && startHold()}
              onKeyUp={cancelHold}
              onBlur={cancelHold}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className="hold-fill" aria-hidden="true" />
              {/* Both labels share one grid cell so the button keeps its width and the finger never ends up outside it. */}
              <span className="hold-label">
                <span className={holding ? 'off' : undefined}>Hold to erase everything</span>
                <span className={holding ? undefined : 'off'}>Keep holding…</span>
              </span>
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}

function SaveFile() {
  const [pending, setPending] = useState<SaveData>()
  const [error, setError] = useState<string>()
  const input = useRef<HTMLInputElement>(null)

  const download = () => {
    const now = Date.now()
    const { categories, sessions, worldSaves, sound } = useStore.getState()
    const url = URL.createObjectURL(new Blob([exportSave({ categories, sessions, worldSaves, sound }, now)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: exportFilename(now) })
    a.click()
    URL.revokeObjectURL(url)
  }

  const choose = async (file?: File) => {
    if (!file) return
    const result = parseSave(await file.text())
    if ('error' in result) return setError(result.error)
    setError(undefined)
    setPending(result.data)
  }

  return (
    <>
      <p className="muted small">Keep a copy of your sessions, categories and maps, or move them to another device. A session in progress isn't included.</p>
      <div className="actions">
        <button onClick={download}>Export save</button>
        <button onClick={() => input.current?.click()}>Import save…</button>
        <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {error && <p className="muted small" role="alert">{error}</p>}
      {pending && <ImportDialog data={pending} onClose={() => setPending(undefined)} />}
    </>
  )
}

function ImportDialog({ data, onClose }: { data: SaveData; onClose: () => void }) {
  const importSave = useStore((s) => s.importSave)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="import-title" onClose={onClose}>
      <h2 id="import-title">Replace your progress with this save?</h2>
      <p>
        The file has {data.sessions.length} {data.sessions.length === 1 ? 'session' : 'sessions'} and {data.categories.length} {data.categories.length === 1 ? 'category' : 'categories'}.
        Importing replaces everything on this device, including any session in progress. Export first if you want a copy.
      </p>
      <div className="actions">
        <button autoFocus onClick={onClose}>Cancel</button>
        <button className="primary" onClick={() => { importSave(data); onClose() }}>Replace</button>
      </div>
    </dialog>
  )
}
