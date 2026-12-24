import { useEffect, useState } from 'react'
import { backupDue } from './backup'
import { BackArrow } from './components'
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
import { WorldMap } from './views/WorldMap'
import { worlds } from './worlds'

const NAV = [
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
          go({ view: 'home' })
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

  const camp = () => go({ view: 'home' })
  if (view === 'home') {
    return (
      <Home
        bar={<TopBar view={view} go={go} />}
        onMap={(id) => go({ view: 'world', worldId: id })}
        onStart={(id) => go({ view: 'start', worldId: id })}
      />
    )
  }
  if (view === 'world' && world) return <WorldMap world={world} onStart={() => go({ view: 'start', worldId: world.id })} onBack={camp} />
  if (view === 'start' && world) return <StartSession world={world} onCancel={camp} onMap={() => go({ view: 'world', worldId: world.id })} />

  return (
    <div className="shell">
      <TopBar view={view} go={go} />
      <main key={view} className="fade-in">
        {view === 'atlas' && world ? (
          <button className="text back" onClick={() => go({ view: 'journal', worldId: world.id })}><BackArrow />Journal</button>
        ) : (
          <button className="text back phone-only" onClick={camp}><BackArrow />Camp</button>
        )}
        {view === 'journal' && world?.Journal && <world.Journal />}
        {view === 'atlas' && world?.Atlas && <world.Atlas />}
        {view === 'history' && <History />}
        {view === 'settings' && <Settings />}
      </main>
    </div>
  )
}

/** The way home and to History and Settings. On a phone the inner pages have a back button instead. */
function TopBar({ view, go }: { view: Route['view']; go: (r: Route) => void }) {
  const sessions = useStore((s) => s.sessions)
  const prefs = useStore((s) => s.prefs)
  // The backup reminder itself is in Settings; here it is only a small light.
  const nudge = backupDue(sessions, prefs, Date.now())
  return (
    <header className="bar">
      <button className="text brand" onClick={() => go({ view: 'home' })}>Small Hours</button>
      <nav>
        {NAV.map(([id, label]) => (
          <button key={id} className="text" aria-current={view === id ? 'page' : undefined} onClick={() => go({ view: id })}>
            {label}
            {id === 'settings' && nudge && <span className="ember-dot" role="img" aria-label="(time for a backup)" />}
          </button>
        ))}
      </nav>
    </header>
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
        this tab stays open; export a save from Settings to be safe.
      </p>
      <button className="text" onClick={() => setDismissed(true)}>Dismiss</button>
    </div>
  )
}
