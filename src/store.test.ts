import { beforeEach, describe, expect, it, vi } from 'vitest'

// store.ts touches window and persists to localStorage; tests run in node.
vi.stubGlobal('window', {
  addEventListener: () => {},
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
})
const { useStore } = await import('./store')
const { DEFAULT_PREFS } = await import('./prefs')

describe('startSession destination gate', () => {
  beforeEach(() => useStore.getState().resetAll())

  it('refuses a Wanderer session with no destination', () => {
    useStore.getState().startSession({ worldId: 'wanderer' })
    expect(useStore.getState().active).toBeUndefined()
  })

  it('starts sessions for worlds with no canStart rule', () => {
    useStore.getState().startSession({ worldId: 'little-worlds' })
    expect(useStore.getState().active).toBeDefined()
  })
})

describe('archiving categories', () => {
  beforeEach(() => useStore.getState().resetAll())

  it('archives and restores without losing the name, and clears it as the Start default', () => {
    const { setArchived, setPrefs } = useStore.getState()
    setPrefs({ categoryId: 'reading' })
    setArchived('reading', true)
    let reading = useStore.getState().categories.find((c) => c.id === 'reading')
    expect(reading).toEqual({ id: 'reading', name: 'Reading', archived: true })
    expect(useStore.getState().prefs.categoryId).toBeUndefined()
    setArchived('reading', false)
    reading = useStore.getState().categories.find((c) => c.id === 'reading')
    expect(reading).toEqual({ id: 'reading', name: 'Reading' })
  })

  it('keeps archived categories after the active ones', () => {
    const { setArchived } = useStore.getState()
    setArchived('focus', true)
    setArchived('work', true)
    setArchived('focus', false)
    const ids = useStore.getState().categories.map((c) => c.id)
    expect(ids.slice(-2)).toEqual(['focus', 'work'])
    expect(useStore.getState().categories.findIndex((c) => c.archived)).toBe(ids.length - 1)
  })
})

describe('undoFinish', () => {
  beforeEach(() => useStore.getState().resetAll())

  const finishOne = () => {
    const st = useStore.getState()
    st.startSession({ worldId: 'little-worlds' })
    const active = useStore.getState().active!
    st.saveWorld('little-worlds', { before: true })
    const saveBefore = useStore.getState().worldSaves['little-worlds']
    const done = st.finish()!
    st.saveWorld('little-worlds', { after: true })
    return { active, done, saveBefore, saveAfter: useStore.getState().worldSaves['little-worlds'] }
  }

  it('restores the session, drops the record and rolls the world back', () => {
    const u = finishOne()
    expect(useStore.getState().undoFinish(u)).toBe(true)
    const s = useStore.getState()
    expect(s.active?.id).toBe(u.active.id)
    expect(s.sessions).toHaveLength(0)
    expect(s.worldSaves['little-worlds']).toEqual({ before: true })
  })

  it('refuses once the world has changed since', () => {
    const u = finishOne()
    useStore.getState().saveWorld('little-worlds', { later: true })
    expect(useStore.getState().undoFinish(u)).toBe(false)
    expect(useStore.getState().sessions).toHaveLength(1)
  })

  it('still undoes with a parsed copy of the undo, as after a reload', () => {
    const u = JSON.parse(JSON.stringify(finishOne()))
    expect(useStore.getState().undoFinish(u)).toBe(true)
    expect(useStore.getState().worldSaves['little-worlds']).toEqual({ before: true })
  })

  it('preserves a note edited on Summary when undoing finish', () => {
    const u = finishOne()
    useStore.getState().updateSession(u.done.id, { description: 'Drafted chapter 2' })
    expect(useStore.getState().undoFinish(u)).toBe(true)
    expect(useStore.getState().active?.description).toBe('Drafted chapter 2')
  })
})

describe('when the browser refuses to save', () => {
  beforeEach(() => useStore.getState().resetAll())

  it('still finishes the session in memory instead of throwing halfway', async () => {
    const { storageFailing } = await import('./storageHealth')
    const ls = (window as unknown as { localStorage: Storage }).localStorage
    const setItem = ls.setItem
    ls.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
    try {
      useStore.getState().startSession({ worldId: 'little-worlds' })
      const done = useStore.getState().finish()
      expect(done).toBeDefined()
      expect(useStore.getState().sessions.map((s) => s.id)).toEqual([done!.id])
      expect(storageFailing()).toBe(true)
    } finally {
      ls.setItem = setItem
    }
    useStore.getState().resetAll()
    expect(storageFailing()).toBe(false)
  })
})

describe('active session description', () => {
  beforeEach(() => useStore.getState().resetAll())

  it('updates and clears the active session note', () => {
    useStore.getState().startSession({ worldId: 'little-worlds' })
    useStore.getState().setActiveDescription('Writing tests')
    expect(useStore.getState().active?.description).toBe('Writing tests')
    useStore.getState().setActiveDescription('')
    expect(useStore.getState().active?.description).toBeUndefined()
  })
})

describe('session edits', () => {
  beforeEach(() => useStore.getState().resetAll())

  it('corrects a session and never credits more than its span', () => {
    useStore.setState({ sessions: [{ id: 'a', worldId: 'w', startedAt: 0, endedAt: 600_000, creditedMs: 500_000, description: 'x' }] })
    useStore.getState().updateSession('a', { categoryId: 'reading', description: '', creditedMs: 9_000_000 })
    const [s] = useStore.getState().sessions
    expect(s).toEqual({ id: 'a', worldId: 'w', startedAt: 0, endedAt: 600_000, creditedMs: 600_000, categoryId: 'reading' })
    useStore.getState().removeSession('a')
    expect(useStore.getState().sessions).toHaveLength(0)
  })
})

describe('rehydrating saved prefs', () => {
  it('fills in fields a saved prefs object predates', async () => {
    const blob = { state: { categories: [], sessions: [], worldSaves: {}, prefs: { motion: 'reduce', duration: 25 } }, version: 5 }
    useStore.persist.setOptions({ storage: { getItem: () => blob as never, setItem: () => {}, removeItem: () => {} } })
    await useStore.persist.rehydrate()
    const { prefs } = useStore.getState()
    expect(prefs.motion).toBe('reduce')
    expect(prefs.duration).toBe(25)
    expect(prefs.volume).toEqual(DEFAULT_PREFS.volume)
  })
})

describe('resetAll', () => {
  it('clears session-derived prefs while keeping volume and motion', () => {
    useStore.setState({
      prefs: { ...DEFAULT_PREFS, categoryId: 'custom-cat', recapDismissed: 12345, motion: 'reduce', volume: { master: 0.4, ambience: 0.5, footsteps: 0.6 } },
    })
    useStore.getState().resetAll()
    const { prefs } = useStore.getState()
    expect(prefs.categoryId).toBeUndefined()
    expect(prefs.recapDismissed).toBeUndefined()
    expect(prefs.motion).toBe('reduce')
    expect(prefs.volume).toEqual({ master: 0.4, ambience: 0.5, footsteps: 0.6 })
  })
})
