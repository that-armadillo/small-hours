// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { chime, bell, notify } = vi.hoisted(() => ({ chime: vi.fn(), bell: vi.fn(), notify: vi.fn() }))
vi.mock('./audio', () => ({ chime, createSoundscape: () => ({ update() {}, arrive() {}, destroy() {}, bell }) }))
vi.mock('./pixiScene', () => ({ createScene: async () => ({ set() {}, destroy() {} }) }))
vi.mock('../notify', () => ({ notifyIfHidden: notify }))

import { start } from '../session/engine'
import { useStore } from '../store'
import { WandererScene } from './Scene'
import { regionFor, newSave } from './save'

const MIN = 60_000
const run = (extra: { untilArrival?: boolean }, from: number, to: number) => {
  const session = start({ worldId: 'wanderer', plannedMs: MIN, ...extra }, 0)
  const at = (elapsedMs: number) => <WandererScene session={session} elapsedMs={elapsedMs} paused={false} immersive={false} />
  const view = render(at(from))
  view.rerender(at(to))
}

beforeEach(() => {
  // jsdom has no matchMedia.
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  vi.clearAllMocks()
  const save = newSave(1234)
  useStore.getState().saveWorld('wanderer', { ...save, destination: regionFor(save).pois[0].id })
  useStore.getState().setPrefs({ arrivalAlert: true })
})
afterEach(cleanup)

it('chimes and notifies when a planned session is up', () => {
  run({}, MIN - 1, MIN)
  expect(chime).toHaveBeenCalledOnce()
  expect(notify.mock.calls[0][0]).toBe('Your 1 min is up')
  expect(bell).not.toHaveBeenCalled()
})

it('only rings the soft bell without the opt-in, or when the session is "Until I arrive"', () => {
  run({ untilArrival: true }, MIN - 1, MIN)
  useStore.getState().setPrefs({ arrivalAlert: false })
  run({}, MIN - 1, MIN)
  expect(chime).not.toHaveBeenCalled()
  expect(notify).not.toHaveBeenCalled()
  expect(bell).toHaveBeenCalledTimes(2)
})

it('says nothing on reopening a session already past its time', () => {
  run({}, 2 * MIN, 2 * MIN + 1)
  expect(chime).not.toHaveBeenCalled()
})
