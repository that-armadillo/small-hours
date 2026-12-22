import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { STORE_VERSION, migrate } from './migrate'
import { MAX_LOGGED_MIN } from './history'
import { DEFAULT_PREFS, type Prefs, type Volume, normalizePrefs } from './prefs'
import * as engine from './session/engine'
import type { ActiveSession, CompletedSession, StartOptions } from './session/engine'
import type { SaveData } from './saveFile'
import { safeStorage } from './storageHealth'
import { startAllowed, worlds } from './worlds'

export interface ActivityCategory {
  id: string
  name: string
  /** Hidden from the pickers, but past sessions keep their name. Added in store v4. */
  archived?: boolean
}

const defaultCategories: ActivityCategory[] = [
  'Focus', 'Work', 'Creating', 'Reading', 'Studying', 'Exercise', 'Cleaning / Chores', 'Personal Projects', 'Other',
].map((name) => ({ id: name.toLowerCase().replace(/[^a-z]+/g, '-'), name }))

/** What it takes to take back an "End session": the session as it was and its world's save on either side of the credit. */
export interface FinishUndo {
  active: ActiveSession
  done: CompletedSession
  saveBefore: unknown
  saveAfter: unknown
}

/** The parts of a past session that can be corrected from History. */
export type SessionEdit = Partial<Pick<CompletedSession, 'categoryId' | 'description' | 'creditedMs'>>

interface Data {
  categories: ActivityCategory[]
  sessions: CompletedSession[]
  active?: ActiveSession
  /** Each world owns and validates its own save shape. */
  worldSaves: Record<string, unknown>
  prefs: Prefs
}

interface Actions {
  startSession(opts: StartOptions): void
  pause(): void
  resume(): void
  touch(): void
  setActiveDescription(description: string): void
  creditUpTo(ms: number): void
  finish(): CompletedSession | undefined
  /** Puts a just-finished session back. Refuses (false) if anything has happened since. */
  undoFinish(u: FinishUndo): boolean
  /** Adds a session that was never timed. It belongs to no world (`worldId` is empty), so no world is credited. */
  logSession(s: Pick<CompletedSession, 'categoryId' | 'description' | 'endedAt' | 'creditedMs'>): void
  updateSession(id: string, edit: SessionEdit): void
  removeSession(id: string): void
  moveCategory(id: string, toIndex: number): void
  resetAll(): void
  importSave(data: SaveData): void
  saveWorld(id: string, save: unknown): void
  setVolume(patch: Partial<Volume>): void
  setPrefs(patch: Partial<Prefs>): void
  addCategory(name: string): string
  renameCategory(id: string, name: string): void
  setArchived(id: string, archived: boolean): void
}

const STORAGE_KEY = 'small-hours'

/** By content, not identity: an undo kept across a reload (or a sync from another tab) holds a parsed copy. */
const sameSave = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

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
        setActiveDescription: (description) =>
          set((s) => {
            if (!s.active) return s
            if (!description) {
              const { description: _, ...rest } = s.active
              return { active: rest }
            }
            return { active: { ...s.active, description } }
          }),
        creditUpTo: (ms) => update((a, now) => engine.creditUpTo(a, ms, now)),
        finish: () => {
          const { active, sessions } = get()
          if (!active) return
          const done = engine.finish(active, Date.now())
          // Session id guards against double-crediting if finish runs twice.
          set({ active: undefined, sessions: sessions.some((s) => s.id === done.id) ? sessions : [...sessions, done] })
          return done
        },
        undoFinish: ({ active, done, saveBefore, saveAfter }) => {
          const { active: running, sessions, worldSaves } = get()
          const latest = sessions.at(-1)
          // Only while nothing has moved on: no new session, this one still the latest, the world exactly as the credit left it.
          if (running || latest?.id !== done.id || !sameSave(worldSaves[done.worldId], saveAfter)) return false
          const reopened = engine.reopen(active, done.endedAt, Date.now())
          if (latest.description) reopened.description = latest.description
          else delete reopened.description
          const { [done.worldId]: _, ...others } = worldSaves
          set({
            active: reopened,
            sessions: sessions.slice(0, -1),
            worldSaves: saveBefore === undefined ? others : { ...worldSaves, [done.worldId]: saveBefore },
          })
          return true
        },
        logSession: ({ categoryId, description, endedAt, creditedMs }) => {
          const end = Math.min(endedAt, Date.now())
          const ms = Math.min(creditedMs, MAX_LOGGED_MIN * 60_000)
          if (!Number.isFinite(end) || !(ms > 0)) return
          const s: CompletedSession = { id: crypto.randomUUID(), categoryId, ...(description && { description }), worldId: '', startedAt: end - ms, endedAt: end, creditedMs: ms }
          set((st) => ({ sessions: [...st.sessions, s].sort((a, b) => a.endedAt - b.endedAt) }))
        },
        updateSession: (id, edit) =>
          set((s) => ({
            sessions: s.sessions.map((x) => {
              if (x.id !== id) return x
              const next = { ...x, ...edit }
              // A logged session has no real span, only the length it was given, so the start follows the length.
              if (!x.worldId) next.startedAt = x.endedAt - Math.min(next.creditedMs, MAX_LOGGED_MIN * 60_000)
              // Credited time can only shrink to what the session's wall-clock span allows.
              next.creditedMs = Math.max(0, Math.min(next.creditedMs, next.endedAt - next.startedAt))
              if (!next.description) delete next.description
              return next
            }),
          })),
        removeSession: (id) => set((s) => ({ sessions: s.sessions.filter((x) => x.id !== id) })),
        moveCategory: (id, to) =>
          set((s) => {
            const item = s.categories.find((c) => c.id === id)
            if (!item) return s
            const list = s.categories.filter((c) => c.id !== id)
            list.splice(Math.max(0, Math.min(to, list.length)), 0, item)
            return { categories: list }
          }),
        resetAll: () => set((s) => ({ categories: defaultCategories, sessions: [], active: undefined, worldSaves: {}, prefs: { ...s.prefs, categoryId: undefined, recapDismissed: undefined, backupDismissedAt: undefined } })),
        importSave: (data) => set({ ...data, active: undefined }),
        saveWorld: (id, save) => set((s) => ({ worldSaves: { ...s.worldSaves, [id]: save } })),
        setVolume: (patch) => set((s) => ({ prefs: { ...s.prefs, volume: { ...s.prefs.volume, ...patch } } })),
        setPrefs: (patch) => set((s) => ({ prefs: { ...s.prefs, ...patch } })),
        addCategory: (name) => {
          const id = crypto.randomUUID()
          set((s) => ({ categories: [...s.categories, { id, name }] }))
          return id
        },
        renameCategory: (id, name) =>
          set((s) => ({ categories: s.categories.map((c) => (c.id === id ? { ...c, name } : c)) })),
        setArchived: (id, archived) =>
          set((s) => {
            const item = s.categories.find((c) => c.id === id)
            if (!item) return s
            const { archived: _, ...rest } = item
            // Archived ones live at the end, so the active ones stay a prefix and reorder by plain index.
            const list = s.categories.filter((c) => c.id !== id)
            const firstArchived = list.findIndex((c) => c.archived)
            if (archived) list.push({ ...rest, archived: true })
            else list.splice(firstArchived < 0 ? list.length : firstArchived, 0, rest)
            return {
            categories: list,
            // An archived category can't stay the Start screen's default.
            prefs: archived && s.prefs.categoryId === id ? { ...s.prefs, categoryId: undefined } : s.prefs,
            }
          }),
      }
    },
    {
      name: STORAGE_KEY,
      version: STORE_VERSION,
      // Never lets a failed write throw out of an action; the app warns instead (see StorageWarning).
      storage: createJSONStorage(() => safeStorage(() => window.localStorage)),
      migrate: (persisted, version) => migrate(persisted, version) as Required<Data>,
      partialize: ({ categories, sessions, active, worldSaves, prefs }) => ({ categories, sessions, active, worldSaves, prefs }),
      // persist merges shallowly, so a saved `prefs` from before a new field would replace the defaults wholesale.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Data>
        // JSON drops an undefined `active`, so take it as read: a session another tab finished must not linger here,
        // or this tab's heartbeat would write it back.
        return { ...current, ...p, active: p.active, prefs: normalizePrefs(p.prefs) }
      },
    },
  ),
)

// Keep tabs in sync so one tab can't overwrite a session another tab already finished.
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) useStore.persist.rehydrate()
})
