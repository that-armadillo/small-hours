// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '../store'
import { Summary } from './Summary'

describe('Summary reflection note', () => {
  beforeEach(() => {
    // jsdom has no matchMedia.
    window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    useStore.getState().resetAll()
  })

  afterEach(() => {
    cleanup()
    useStore.getState().resetAll()
  })

  it('edits the session note directly on Summary and keeps it on Keep going', () => {
    const st = useStore.getState()
    st.startSession({ worldId: 'little-worlds', description: 'Initial' })
    const active = useStore.getState().active!
    const saveBefore = useStore.getState().worldSaves['little-worlds']
    const done = st.finish()!
    const saveAfter = useStore.getState().worldSaves['little-worlds']
    const undo = { active, done, saveBefore, saveAfter }

    const onUndo = vi.fn(() => useStore.getState().undoFinish(undo))
    const { getByLabelText, getByRole } = render(
      <Summary session={done} events={[]} onClose={() => {}} onUndo={onUndo} />,
    )

    const input = getByLabelText('Note') as HTMLInputElement
    expect(input.value).toBe('Initial')
    fireEvent.change(input, { target: { value: 'Polished the map view' } })
    expect(useStore.getState().sessions[0].description).toBe('Polished the map view')

    fireEvent.click(getByRole('button', { name: 'Keep going' }))
    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(useStore.getState().active?.description).toBe('Polished the map view')
  })
})
