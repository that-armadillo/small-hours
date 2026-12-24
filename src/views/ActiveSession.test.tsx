// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STALE_MS, creditedMs, pause, start } from '../session/engine'
import { useStore } from '../store'
import { ActiveSessionView } from './ActiveSession'

const T0 = 1_700_000_000_000
const seen = () => useStore.getState().active!.lastSeenAt

const setVisibility = (state: 'hidden' | 'visible') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

const mount = (lastSeenAt = T0) => {
  const active = { ...start({ worldId: 'none' }, T0), lastSeenAt }
  useStore.setState({ active })
  return render(<ActiveSessionView active={active} onFinished={() => {}} />)
}

describe('session heartbeat', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 })
    // jsdom has no <dialog> modal support, and a stale session opens the recovery dialog.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true
    }
  })
  afterEach(() => {
    cleanup()
    setVisibility('visible')
    useStore.setState({ active: undefined })
    vi.useRealTimers()
  })

  it('records the last time the tab was seen when it is hidden', () => {
    mount()
    vi.setSystemTime(T0 + 60_000)
    setVisibility('hidden')
    expect(seen()).toBe(T0 + 60_000)
  })

  it('does nothing when the tab becomes visible again', () => {
    mount()
    vi.setSystemTime(T0 + 60_000)
    setVisibility('visible')
    expect(seen()).toBe(T0)
  })

  it('records the time on pagehide', () => {
    mount()
    vi.setSystemTime(T0 + 30_000)
    window.dispatchEvent(new Event('pagehide'))
    expect(seen()).toBe(T0 + 30_000)
  })

  it('beats every 15 seconds while the tab is open', () => {
    mount()
    vi.advanceTimersByTime(15_000)
    expect(seen()).toBe(T0 + 15_000)
    vi.advanceTimersByTime(15_000)
    expect(seen()).toBe(T0 + 30_000)
  })

  it('leaves a stale session alone, so the gap is still found on reopen', () => {
    const old = T0 - STALE_MS - 1
    mount(old)
    setVisibility('hidden')
    window.dispatchEvent(new Event('pagehide'))
    vi.advanceTimersByTime(15_000)
    expect(seen()).toBe(old)
  })

  it('stops listening once the session view is gone', () => {
    const view = mount()
    view.unmount()
    vi.setSystemTime(T0 + 90_000)
    setVisibility('hidden')
    window.dispatchEvent(new Event('pagehide'))
    vi.advanceTimersByTime(60_000)
    expect(seen()).toBe(T0)
  })

  it('freezes displayed timer at lastSeenAt when a session is stale', () => {
    const old = T0 - STALE_MS - 60_000
    const { getByRole } = mount(old)
    expect(getByRole('timer').textContent).toBe('00:00')
  })
})

describe('coming back to a stale session', () => {
  const MIN = 60_000
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 + 46 * MIN })
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true
    }
  })
  afterEach(() => {
    cleanup()
    useStore.setState({ active: undefined })
    vi.useRealTimers()
  })
  const credited = () => creditedMs(useStore.getState().active!, Date.now())

  it('counts nothing until the person has chosen', () => {
    const view = mount(T0 + 6 * MIN)
    expect((view.getByText('Keep going') as HTMLButtonElement).disabled).toBe(true)
    expect((view.getByText('Finish session') as HTMLButtonElement).disabled).toBe(true)
  })

  it.each([['All 46 min', 46], ['Only the first 6 min', 6]])('counts "%s"', (label, min) => {
    const view = mount(T0 + 6 * MIN)
    fireEvent.click(view.getByLabelText(label))
    fireEvent.click(view.getByText('Keep going'))
    expect(credited()).toBe(min * MIN)
  })

  it('counts any other amount, up to the time that passed', () => {
    const view = mount(T0 + 6 * MIN)
    fireEvent.click(view.getByLabelText('Other'))
    fireEvent.change(view.getByLabelText('Minutes to count'), { target: { value: '99' } })
    fireEvent.click(view.getByText('Keep going'))
    expect(credited()).toBe(46 * MIN)
  })
})

describe('session note', () => {
  afterEach(() => {
    cleanup()
    useStore.setState({ active: undefined })
  })

  it('can be written without pausing the timer', () => {
    const active = start({ worldId: 'none' }, Date.now())
    useStore.setState({ active })
    const view = render(<ActiveSessionView active={active} onFinished={() => {}} />)
    fireEvent.click(view.getByText('Add a note'))
    const input = view.getByLabelText('Session note')
    expect(document.activeElement).toBe(input)
    fireEvent.change(input, { target: { value: 'chapter two' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    const now = useStore.getState().active!
    expect(now.description).toBe('chapter two')
    expect(now.segments).toEqual(active.segments)
    expect(view.queryByLabelText('Session note')).toBeNull()
  })

  it('shows the note once while paused, still editable', () => {
    const now = Date.now()
    const active = pause(start({ worldId: 'none', description: 'chapter two' }, now), now)
    useStore.setState({ active })
    const view = render(<ActiveSessionView active={active} onFinished={() => {}} />)
    expect(view.getAllByText('chapter two')).toHaveLength(1)
    expect(view.queryByLabelText('Session note')).toBeNull()
    fireEvent.click(view.getByText('chapter two'))
    expect((view.getByLabelText('Session note') as HTMLInputElement).value).toBe('chapter two')
  })
})
