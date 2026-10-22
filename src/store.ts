import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { STORE_VERSION, migrate } from './migrate'
import { DEFAULT_PREFS, type Prefs } from './prefs'
import * as engine from './session/engine'
import type { ActiveSession, CompletedSession, StartOptions } from './session/engine'
import type { SaveData } from './saveFile'
import { startAllowed, worlds } from './worlds'

export interface ActivityCategory {
  id: string
  name: string
}

const defaultCategories: ActivityCategory[] = [
  'Focus', 'Work', 'Creating', 'Reading', 'Studying', 'Exercise', 'Cleaning / Chores', 'Personal Projects', 'Other',
].map((name) => ({ id: name.toLowerCase().replace(/[^a-z]+/g, '-'), name }))

interface Data {
  categories: ActivityCategory[]
  sessions: CompletedSession[]
  active?: ActiveSession
  /** Each world owns and validates its own save shape. */
  worldSaves: Record<string, unknown>
  /** Synthesized scene sound. Off until the user turns it on. */
  sound: boolean
  prefs: Prefs
}

interface Actions {
  startSession(opts: StartOptions): void
  pause(): void
  resume(): void
  touch(): void
  creditUpTo(ms: number): void
  finish(): CompletedSession | undefined
  moveCategory(id: string, toIndex: number): void
  resetAll(): void
  importSave(data: SaveData): void
  saveWorld(id: string, save: unknown): void
  setSound(on: boolean): void
  setPrefs(patch: Partial<Prefs>): void
  addCategory(name: string): string
  renameCategory(id: string, name: string): void
}

const STORAGE_KEY = 'small-hours'

// shortcut: one localStorage blob (~5MB cap, synchronous writes). Move to IndexedDB (Dexie) when world/map data grows.
export const useStore = create<Data & Actions>()(
  persist(
    (set, get) => {
      const update = (fn: (a: ActiveSession, now: number) => ActiveSession) => {
        const a = get().active
        if (a) set({ active: fn(a, Date.now()) })
      }
      return {
        categories: defaultCategories,
        sessions: [],
        worldSaves: {},
        sound: false,
        prefs: DEFAULT_PREFS,
        startSession: (opts) => {
          // worlds.tsx imports this store; the cycle is safe because both only use each other at call time.
          const world = worlds.find((w) => w.id === opts.worldId)
          if (world && !startAllowed(world, get().worldSaves[world.id])) return
          set({ active: engine.start(opts, Date.now()) })
        },
        pause: () => update(engine.pause),
        resume: () => update(engine.resume),
        touch: () => update((a, now) => ({ ...a, lastSeenAt: now })),
        creditUpTo: (ms) => update((a, now) => engine.creditUpTo(a, ms, now)),
        finish: () => {
          const { active, sessions } = get()
          if (!active) return
          const done = engine.finish(active, Date.now())
          // Session id guards against double-crediting if finish runs twice.
          set({ active: undefined, sessions: sessions.some((s) => s.id === done.id) ? sessions : [...sessions, done] })
          return done
        },
        moveCategory: (id, to) =>
          set((s) => {
            const item = s.categories.find((c) => c.id === id)
            if (!item) return s
            const list = s.categories.filter((c) => c.id !== id)
            list.splice(Math.max(0, Math.min(to, list.length)), 0, item)
            return { categories: list }
          }),
        resetAll: () => set({ categories: defaultCategories, sessions: [], active: undefined, worldSaves: {} }),
        importSave: (data) => set({ ...data, active: undefined }),
        saveWorld: (id, save) => set((s) => ({ worldSaves: { ...s.worldSaves, [id]: save } })),
        setSound: (sound) => set({ sound }),
        setPrefs: (patch) => set((s) => ({ prefs: { ...s.prefs, ...patch } })),
        addCategory: (name) => {
          const id = crypto.randomUUID()
          set((s) => ({ categories: [...s.categories, { id, name }] }))
          return id
        },
        renameCategory: (id, name) =>
          set((s) => ({ categories: s.categories.map((c) => (c.id === id ? { ...c, name } : c)) })),
      }
    },
    {
      name: STORAGE_KEY,
      version: STORE_VERSION,
      migrate: (persisted, version) => migrate(persisted, version) as Required<Data>,
      partialize: ({ categories, sessions, active, worldSaves, sound, prefs }) => ({ categories, sessions, active, worldSaves, sound, prefs }),
    },
  ),
)

// Keep tabs in sync so one tab can't overwrite a session another tab already finished.
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) useStore.persist.rehydrate()
})
