/** Where the app is, kept in the URL hash so a refresh stays put and the browser's Back button works. */
export type Route =
  | { view: 'home' | 'history' | 'settings' }
  | { view: 'world' | 'start'; worldId: string }

export function parseRoute(hash: string): Route {
  const [a, b, c] = hash.replace(/^#\/?/, '').split('/')
  if (a === 'history' || a === 'settings') return { view: a }
  if (a === 'w' && b) return { view: c === 'start' ? 'start' : 'world', worldId: decodeURIComponent(b) }
  return { view: 'home' }
}

export function routeHash(r: Route): string {
  if (r.view === 'home') return '#/'
  if (r.view === 'world' || r.view === 'start') return `#/w/${encodeURIComponent(r.worldId)}${r.view === 'start' ? '/start' : ''}`
  return `#/${r.view}`
}
