import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { backupDue, unsavedSessions } from '../backup'
import { AddCategory, dateText } from '../components'
import { askToNotify, notifyPermission } from '../notify'
import { type DurationPref, PRESETS } from '../prefs'
import { downloadSave } from '../downloadSave'
import { parseSave, type SaveData } from '../saveFile'
import { storagePersisted } from '../storageHealth'
import { useStore } from '../store'

const HOLD_MS = 3000

export function Settings() {
  const all = useStore((s) => s.categories)
  const categories = all.filter((c) => !c.archived)
  const archived = all.filter((c) => c.archived)
  const setArchived = useStore((s) => s.setArchived)
  const renameCategory = useStore((s) => s.renameCategory)
  const moveCategory = useStore((s) => s.moveCategory)
  const volume = useStore((s) => s.prefs.volume)
  const setVolume = useStore((s) => s.setVolume)
  const prefs = useStore((s) => s.prefs)
  const setPrefs = useStore((s) => s.setPrefs)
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
    const cancel = () => setDrag(undefined)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', cancel)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', cancel)
    }
  }, [drag?.id, moveCategory]) // rebind only when a drag starts or ends, not on every slot change

  // Show the drop line only where dropping would actually change the order.
  const showLine = drag && drag.slot !== drag.from && drag.slot !== drag.from + 1
  const lineClass = (i: number) =>
    showLine ? (drag.slot === i ? 'drop-before' : drag.slot === categories.length && i === categories.length - 1 ? 'drop-after' : '') : ''

  return (
    <>
      <h1>Settings</h1>
      <div className="settings">
        <section>
          <h2>Sound</h2>
          <Level label="Volume" value={volume.master} onChange={(master) => setVolume({ master })} offText="Off" />
          <Level label="Ambience" value={volume.ambience} onChange={(ambience) => setVolume({ ambience })} disabled={!volume.master} />
          <Level label="Footsteps" value={volume.footsteps} onChange={(footsteps) => setVolume({ footsteps })} disabled={!volume.master} />
          <ArrivalAlert />
        </section>

        <section>
          <h2>When I start a session</h2>
          <Choice
            label="Activity"
            value={prefs.categoryId ?? ''}
            options={[['', 'None'], ...categories.map((c) => [c.id, c.name] as const)]}
            onChange={(id) => setPrefs({ categoryId: id || undefined })}
          />
          <Choice
            label="Length"
            value={String(prefs.duration)}
            options={[['goal', 'Until I arrive'], ['open', 'Open-ended'], ...PRESETS.map((d) => [String(d), `${d} min`] as const)]}
            onChange={(v) => setPrefs({ duration: v === 'goal' || v === 'open' ? v : (Number(v) as DurationPref) })}
          />
          <p className="meta">Picked for you on the start page. You can still change them each time.</p>
        </section>

        <section>
          <h2>Sky and motion</h2>
          <Choice
            label="Sky"
            value={prefs.sky}
            options={[['real', 'Real time'], ['fast', 'Always changing']]}
            onChange={(sky) => setPrefs({ sky })}
          />
          <p className="meta">
            {prefs.sky === 'real'
              ? 'The sun and moon rise and set as they do where you are, going by your time zone. Nothing is looked up or sent.'
              : 'A whole day and night go by every 20 minutes.'}
          </p>
          <Choice
            label="Reduce motion"
            value={prefs.motion}
            options={[['system', 'Same as device'], ['reduce', 'On'], ['full', 'Off']]}
            onChange={(motion) => setPrefs({ motion })}
          />
        </section>

        <section>
          <div className="section-head">
            <h2>My activities</h2>
            <button className="text is-lit" aria-pressed={editing} onClick={() => setEditing(!editing)}>
              {editing ? 'Done' : 'Edit'}
            </button>
          </div>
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
                        moveCategory(c.id, Math.min(categories.length - 1, i + delta)) // never past the active ones
                      }}
                    >
                      <svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true">
                        {[3, 9].flatMap((x) => [3, 9, 15].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="currentColor" />))}
                      </svg>
                    </button>
                    <input
                      key={c.name}
                      aria-label={`Rename ${c.name}`}
                      defaultValue={c.name}
                      onBlur={(e) => {
                        const name = e.target.value.trim()
                        if (name) renameCategory(c.id, name)
                        else e.target.value = c.name
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur()
                        if (e.key === 'Escape') {
                          e.currentTarget.value = c.name
                          e.currentTarget.blur()
                        }
                      }}
                    />
                    <button className="text" aria-label={`Archive ${c.name}`} disabled={categories.length <= 1} onClick={() => setArchived(c.id, true)}>
                      Archive
                    </button>
                  </li>
                ))}
              </ul>
              <AddCategory />
              {archived.length > 0 && (
                <div className="archived">
                  <h3>Archived</h3>
                  <p className="meta">Hidden when you start a session. Past sessions keep their names.</p>
                  <ul>
                    {archived.map((c) => (
                      <li key={c.id}>
                        {c.name}
                        <button className="text is-lit" aria-label={`Restore ${c.name}`} onClick={() => setArchived(c.id, false)}>Restore</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>

        <section>
          <h2>Your progress</h2>
          <SaveFile />
          <button className="text danger" onClick={() => setConfirming(true)}>Reset all progress</button>
          {confirming && <ResetDialog onClose={() => setConfirming(false)} />}
        </section>
      </div>
    </>
  )
}

/** A setting on one line: its name, and the choice made, which opens the browser's own list. */
function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <label className="row">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </label>
  )
}

/** Opt-in chime plus a system notification (when the tab is hidden) for a session's planned time or arrival. */
function ArrivalAlert() {
  const on = useStore((s) => s.prefs.arrivalAlert)
  const setPrefs = useStore((s) => s.setPrefs)
  const [permission, setPermission] = useState(notifyPermission)
  const toggle = async (next: boolean) => {
    setPrefs({ arrivalAlert: next })
    // Asked here, from the click, never at arrival time.
    if (next) setPermission(await askToNotify())
  }
  return (
    <>
      <label className="row">
        <span>Chime when time's up</span>
        <input type="checkbox" className="sr-only" checked={on} onChange={(e) => void toggle(e.target.checked)} />
        <span className="value" aria-hidden="true">{on ? 'On' : 'Off'}</span>
      </label>
      <p className="meta">
        Rings even with the volume off.{' '}
        {!on ? 'Also sends a notification if Small Hours is in the background.'
          : permission === 'granted' ? 'A notification comes too if Small Hours is in the background.'
          : permission === 'denied' ? 'Notifications are blocked for this site, so only the chime plays.'
          : permission === 'unsupported' ? "This browser can't show notifications, so only the chime plays."
          : 'Notifications are not allowed yet, so only the chime plays.'}
      </p>
    </>
  )
}

/** A 0–100% slider for one sound level. */
function Level({ label, value, onChange, disabled, offText }: { label: string; value: number; onChange: (v: number) => void; disabled?: boolean; offText?: string }) {
  const pct = Math.round(value * 100)
  const text = pct === 0 && offText ? offText : `${pct}%`
  return (
    <label className="level">
      <span>{label}</span>
      <input type="range" min={0} max={100} step={5} value={pct} disabled={disabled} aria-valuetext={text} style={{ '--at': `${pct}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value) / 100)} />
      <output>{text}</output>
    </label>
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
          <div className="actions"><button className="ember" autoFocus onClick={onClose}>Close</button></div>
        </>
      ) : (
        <>
          <p>This permanently erases every session, your activities, any session in progress and your worlds' maps. It can't be undone.</p>
          <div className="actions">
            <button autoFocus onClick={onClose}>Cancel</button>
            <button
              className={`hold ${holding ? 'is-holding' : ''}`}
              style={{ '--hold-ms': `${HOLD_MS}ms` } as CSSProperties}
              onPointerDown={startHold}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault()
                  if (!e.repeat) startHold()
                }
              }}
              onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && cancelHold()}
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
  const sessions = useStore((s) => s.sessions)
  const prefs = useStore((s) => s.prefs)
  const setPrefs = useStore((s) => s.setPrefs)
  const { lastExportAt } = prefs
  const due = backupDue(sessions, prefs, Date.now())

  const [kept, setKept] = useState<boolean>()
  useEffect(() => void storagePersisted().then(setKept), [])

  const choose = async (file?: File) => {
    if (!file) return
    try {
      const result = parseSave(await file.text())
      if ('error' in result) return setError(result.error)
      setError(undefined)
      setPending(result.data)
    } catch {
      setError("Couldn't read that file.")
    }
  }

  return (
    <>
      <p className="prose">Everything is kept in this browser only. Export a save now and then to have a copy, or to move to another device.</p>
      {due && (
        <p className="prose nudge">
          {unsavedSessions(sessions, lastExportAt)} sessions aren't in any export yet.{' '}
          <button className="text is-lit" onClick={() => setPrefs({ backupDismissedAt: Date.now() })}>Remind me later</button>
        </p>
      )}
      <p className="meta">{lastExportAt ? `Last exported ${dateText(lastExportAt, { month: 'short', day: 'numeric', year: 'numeric' })}.` : 'Never exported from this browser.'}</p>
      {kept !== undefined && (
        <p className="meta">
          {kept
            ? 'This browser has agreed to keep your progress, even when space runs low. Clearing site data still removes it.'
            : 'This browser may clear your progress if space runs low, so an export now and then is worthwhile.'}
        </p>
      )}
      <div className="pair">
        <button onClick={downloadSave}>Export save</button>
        <button onClick={() => input.current?.click()}>Import save</button>
        <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {error && <p className="meta" role="alert">{error}</p>}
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
        The file has {data.sessions.length} {data.sessions.length === 1 ? 'session' : 'sessions'} and {data.categories.length} {data.categories.length === 1 ? 'activity' : 'activities'}.
        Importing replaces everything on this device, including any session in progress. Export first if you want a copy.
      </p>
      <div className="actions">
        <button autoFocus onClick={onClose}>Cancel</button>
        <button className="ember" onClick={() => { importSave(data); onClose() }}>Replace</button>
      </div>
    </dialog>
  )
}
