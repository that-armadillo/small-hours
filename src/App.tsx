import { useEffect, useState } from 'react'
import type { CompletedSession } from './session/engine'
import { useStore } from './store'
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

type View = (typeof NAV)[number][0] | 'world' | 'start'

export function App() {
  const active = useStore((s) => s.active)
  const [view, setView] = useState<View>('home')
  const [worldId, setWorldId] = useState<string>()
  const [summary, setSummary] = useState<{ session: CompletedSession; events: string[] }>()
  const world = worlds.find((w) => w.id === worldId)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view, summary])

  if (active) {
    return (
      <ActiveSessionView
        active={active}
        onFinished={(s, events) => {
          setSummary({ session: s, events })
          setWorldId(s.worldId)
          setView('world')
        }}
      />
    )
  }
  if (summary) return <Summary session={summary.session} events={summary.events} onClose={() => setSummary(undefined)} />

  // World pages belong under Home in the nav.
  const section = view === 'world' || view === 'start' ? 'home' : view

  return (
    <div className="shell">
      <header>
        <h1>
          <button className="brand" onClick={() => setView('home')}>Small Hours</button>
        </h1>
        <nav>
          {NAV.map(([id, label]) => (
            <button key={id} className="ghost" aria-current={section === id ? 'page' : undefined} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main key={view} className="fade-in">
        {view === 'home' && (
          <Home
            onOpenWorld={(id) => {
              setWorldId(id)
              setView('world')
            }}
          />
        )}
        {view === 'world' && world && (
          <WorldHome world={world} onStart={() => setView('start')} onBack={() => setView('home')} />
        )}
        {view === 'start' && world && <StartSession world={world} onCancel={() => setView('world')} />}
        {view === 'history' && <History />}
        {view === 'settings' && <Settings />}
      </main>
    </div>
  )
}
