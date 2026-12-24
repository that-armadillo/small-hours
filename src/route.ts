/** Where the app is, kept in the URL hash so a refresh stays put and the browser's Back button works. */
export type Route =
  | { view: 'home' | 'history' | 'settings' }
  /** A world's pages; 'world' itself is its map. */
  | { view: 'world' | 'start' | 'journal' | 'atlas'; worldId: string }

export function parseRoute(hash: string): Route {
  const [a, b, c] = hash.replace(/^#\/?/, '').split('/')
  if (a === 'history' || a === 'settings') return { view: a }
  if (a === 'w' && b) {
    try {
      return { view: c === 'start' || c === 'journal' || c === 'atlas' ? c : 'world', worldId: decodeURIComponent(b) }
    } catch {
      return { view: 'home' }
    }
  }
  return { view: 'home' }
}

export function routeHash(r: Route): string {
  if (r.view === 'home') return '#/'
  if ('worldId' in r) return `#/w/${encodeURIComponent(r.worldId)}${r.view === 'world' ? '' : `/${r.view}`}`
  return `#/${r.view}`
}
