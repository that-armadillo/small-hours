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
