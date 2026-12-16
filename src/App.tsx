import { useEffect, useState } from 'react'
import { type Route, parseRoute, routeHash } from './route'
import { useStorageFailing } from './storageHealth'
import { useStore } from './store'
import { type StashedSummary, loadSummary, saveSummary } from './summaryStash'
import { ActiveSessionView } from './views/ActiveSession'
import { History } from './views/History'
import { Home } from './views/Home'
import { Settings } from './views/Settings'
import { StartSession } from './views/StartSession'
import { Summary } from './views/Summary'
import { WorldHome } from './views/WorldHome'
import { worlds } from './worlds'

const NAV = [
  ['home', 'Home'],
  ['history', 'History'],
  ['settings', 'Settings'],
] as const

/** The current route, read from the URL hash and updated as it changes (links, Back, Forward). */
function useRoute() {
  const [route, setRoute] = useState(() => parseRoute(location.hash))
  useEffect(() => {
    const sync = () => setRoute(parseRoute(location.hash))
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const go = (r: Route) => {
    if (location.hash !== routeHash(r)) location.hash = routeHash(r)
    setRoute(r)
  }
  return [route, go] as const
}

export function App() {
  return (
    <>
      <Screens />
      <StorageWarning />
    </>
  )
}

function Screens() {
  const active = useStore((s) => s.active)
  const [route, go] = useRoute()
  // Survives a reload of this tab, so the summary and its undo aren't lost to an accidental refresh.
  const [summary, setSummary] = useState<StashedSummary | undefined>(() => {
    const { active, sessions } = useStore.getState()
    return active ? undefined : loadSummary(sessions, Date.now())
  })
  useEffect(() => saveSummary(summary), [summary])
  const worldId = 'worldId' in route ? route.worldId : undefined
  const world = worlds.find((w) => w.id === worldId && w.playable)
  // A link to a world that doesn't exist (or isn't open yet) lands on Home.
  const view = 'worldId' in route && !world ? 'home' : route.view
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view, summary])

  if (active) {
    return (
      <ActiveSessionView
        active={active}
        onFinished={(s, events, undo) => {
          setSummary({ session: s, events, undo })
          if (s.worldId) go({ view: 'world', worldId: s.worldId })
        }}
      />
    )
  }
  if (summary) {
    const { undo } = summary
    return (
      <Summary
        session={summary.session}
        events={summary.events}
        onClose={() => setSummary(undefined)}
        // Back into the session; the Summary goes away because a session is running again.
        onUndo={undo && (() => useStore.getState().undoFinish(undo) && setSummary(undefined))}
      />
    )
  }

  // World pages belong under Home in the nav.
  const section = view === 'world' || view === 'start' || view === 'atlas' ? 'home' : view

  return (
    <div className="shell">
      <header>
        <h1>
          <button className="brand" onClick={() => go({ view: 'home' })}>Small Hours</button>
        </h1>
        <nav>
          {NAV.map(([id, label]) => (
            <button key={id} className="ghost" aria-current={section === id ? 'page' : undefined} onClick={() => go({ view: id })}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main key={view} className="fade-in">
        {view === 'home' && (
          <Home
            onOpenWorld={(id) => go({ view: 'world', worldId: id })}
            onStartWorld={(id) => go({ view: 'start', worldId: id })}
          />
        )}
        {view === 'world' && world && (
          <WorldHome world={world} onStart={() => go({ view: 'start', worldId: world.id })} onBack={() => go({ view: 'home' })} />
        )}
        {view === 'atlas' && world?.Atlas && (
          <>
            <button className="text back" onClick={() => go({ view: 'world', worldId: world.id })}>← {world.name}</button>
            <world.Atlas />
          </>
        )}
        {view === 'start' && world && <StartSession world={world} onCancel={() => go({ view: 'world', worldId: world.id })} />}
        {view === 'history' && <History />}
        {view === 'settings' && <Settings />}
      </main>
    </div>
  )
}

/** Says so, plainly, when the browser stops accepting saves (storage full or blocked). Goes away once a save works. */
function StorageWarning() {
  const failing = useStorageFailing()
  const [dismissed, setDismissed] = useState(false)
  useEffect(() => {
    if (!failing) setDismissed(false) // a later failure should be heard again
  }, [failing])
  if (!failing || dismissed) return null
  return (
    <div className="storage-warning" role="alert">
      <p>
        <strong>Small Hours can't save in this browser right now.</strong> Storage may be full or blocked. Everything is kept while
        this tab stays open; export a save from Settings › Data to be safe.
      </p>
      <button className="text" onClick={() => setDismissed(true)}>Dismiss</button>
    </div>
  )
}
