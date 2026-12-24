import { describe, expect, it } from 'vitest'
import { type Route, parseRoute, routeHash } from './route'

describe('route', () => {
  it('round-trips every view', () => {
    const routes: Route[] = [
      { view: 'home' },
      { view: 'history' },
      { view: 'settings' },
      { view: 'world', worldId: 'wanderer' },
      { view: 'start', worldId: 'wanderer' },
      { view: 'atlas', worldId: 'wanderer' },
      { view: 'journal', worldId: 'wanderer' },
    ]
    for (const r of routes) expect(parseRoute(routeHash(r))).toEqual(r)
  })

  it('falls back to home for anything unknown', () => {
    expect(parseRoute('')).toEqual({ view: 'home' })
    expect(parseRoute('#/nope')).toEqual({ view: 'home' })
    expect(parseRoute('#/w/')).toEqual({ view: 'home' })
    expect(parseRoute('#/w/%E0%A4%A')).toEqual({ view: 'home' })
  })
})
