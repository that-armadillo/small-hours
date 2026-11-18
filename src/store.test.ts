import { beforeEach, describe, expect, it, vi } from 'vitest'

// store.ts touches window and persists to localStorage; tests run in node.
vi.stubGlobal('window', {
  addEventListener: () => {},
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
})
const { useStore } = await import('./store')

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
