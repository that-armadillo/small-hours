import { describe, expect, it } from 'vitest'
import { clock, dateText, duration } from './format'

describe('duration', () => {
  it('rounds up into minutes at the edge instead of showing 60 sec', () => {
    expect(duration(59_400)).toBe('59 sec')
    expect(duration(59_700)).toBe('1 min')
    expect(duration(90 * 60_000)).toBe('1h 30m')
  })
})

describe('clock', () => {
  it('adds hours only when needed', () => {
    expect(clock(65_000)).toBe('01:05')
    expect(clock(3_725_000)).toBe('1:02:05')
  })
})

describe('dateText', () => {
  it('names days in English', () => {
    expect(dateText(new Date(2026, 11, 14).getTime(), { weekday: 'short' })).toBe('Mon')
  })
})
