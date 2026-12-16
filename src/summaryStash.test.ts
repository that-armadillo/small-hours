// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import type { CompletedSession } from './session/engine'
import { SUMMARY_TTL_MS, loadSummary, saveSummary } from './summaryStash'

const NOW = 1_800_000_000_000
const session: CompletedSession = { id: 's1', worldId: 'wanderer', startedAt: NOW - 25 * 60_000, endedAt: NOW - 60_000, creditedMs: 24 * 60_000 }
const undo = { active: { id: 's1', worldId: 'wanderer', segments: [{ start: session.startedAt }], lastSeenAt: NOW }, done: session, saveBefore: { a: 1 }, saveAfter: { a: 2 } }

describe('summary stash', () => {
  beforeEach(() => sessionStorage.clear())

  it('round-trips the summary and its undo', () => {
    saveSummary({ session, events: ['You reached Mossy Ruins.'], undo })
    expect(loadSummary([session], NOW)).toEqual({ session, events: ['You reached Mossy Ruins.'], undo })
  })

  it('clears when there is no summary', () => {
    saveSummary({ session, events: [] })
    saveSummary(undefined)
    expect(loadSummary([session], NOW)).toBeUndefined()
  })

  it('drops a summary for a session that is gone, or from too long ago', () => {
    saveSummary({ session, events: [] })
    expect(loadSummary([], NOW)).toBeUndefined()
    expect(loadSummary([session], session.endedAt + SUMMARY_TTL_MS + 1)).toBeUndefined()
  })

  it('ignores junk', () => {
    sessionStorage.setItem('small-hours:summary', '{not json')
    expect(loadSummary([session], NOW)).toBeUndefined()
    sessionStorage.setItem('small-hours:summary', JSON.stringify({ session: { id: 's1' }, events: [1] }))
    expect(loadSummary([session], NOW)).toBeUndefined()
  })
})
