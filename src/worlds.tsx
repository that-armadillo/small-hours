import type { ComponentType, ReactNode } from 'react'
import type { ActiveSession, CompletedSession } from './session/engine'
import { useStore } from './store'
import { WandererAtlas } from './wanderer/AtlasView'
import { WandererCamp } from './wanderer/Camp'
import { WandererJournal } from './wanderer/JournalView'
import { type PanelProps, WandererPanel } from './wanderer/Panel'
import { WandererScene, preloadScene } from './wanderer/Scene'
import { canStart, creditSession, destinationName, nextDestinationName, suggestedMs, weekRecap } from './wanderer/travel'

export interface SceneProps {
  session: ActiveSession
  elapsedMs: number
  paused: boolean
  immersive: boolean
  /** Session-level readouts (e.g. the planned-time bar) for the scene to place in its corner HUD. */
  hud?: ReactNode
}

export interface CampProps {
  /** The whole camp, the part beside a panel, or a strip along the foot of a phone. */
  kind: 'home' | 'side' | 'foot'
  /** Laid over the picture; it sets --post and --ground, where the signpost stands. */
  children?: ReactNode
}

// World registry. Shared code refers to worlds only through this list, never by hardcoded id.
export interface WorldDefinition {
  id: string
  name: string
  playable: boolean
  /** The picture behind Home, Start and Summary, with this world's own way in to its map and journal on Home. */
  Camp?: ComponentType<CampProps>
  /** The world's map, on a page of its own and over a session. */
  Panel?: ComponentType<PanelProps>
  /** What has been found in this world, on a page of its own. */
  Journal?: ComponentType
  /** A page of its own about past progress (e.g. the regions visited), linked from its journal. */
  Atlas?: ComponentType
  /** What fills the screen during a session. Worlds without one get a plain backdrop. */
  Scene?: ComponentType<SceneProps>
  /** Fetches the Scene's heavy parts ahead of time; called when a session is about to start. Best-effort. */
  preloadScene?: () => Promise<unknown>
  /** Time needed to reach the world's current goal, offered as a session length. */
  suggestedMs?: (save: unknown) => number | undefined
  /** Whether a session may begin; worlds without it always allow one. */
  canStart?: (save: unknown) => boolean
  /** The Start button's label when canStart is false: what to do first. */
  startBlockedHint?: string
  /** Where the current session is headed, for display. */
  destinationName?: (save: unknown) => string | undefined
  /** The stop queued after it, if any, for display. */
  nextDestinationName?: (save: unknown) => string | undefined
  /** Lines for Home's weekly recap about [start, end), from the save and that week's sessions in this world. */
  weekRecap?: (save: unknown, week: { start: number; end: number }, sessions: CompletedSession[]) => string[]
  /** Called once per finished session; returns the new save and lines for the summary. */
  onCredit?: (save: unknown, session: CompletedSession) => { save: unknown; events: string[] }
}

/** Warms up a world's scene a moment before it is likely needed. Never throws; a failure just means loading later. */
export const warmScene = (world: WorldDefinition) => void world.preloadScene?.().catch(() => {})

/** The one gate every session start goes through. */
export const startAllowed = (world: WorldDefinition, save: unknown) => world.canStart?.(save) ?? true

/** Applies a finished session to its world's save. Returns summary lines. */
export function creditWorld(session: CompletedSession): string[] {
  const world = worlds.find((w) => w.id === session.worldId)
  const { worldSaves, saveWorld } = useStore.getState()
  if (!world?.onCredit || worldSaves[world.id] === undefined) return []
  const { save, events } = world.onCredit(worldSaves[world.id], session)
  saveWorld(world.id, save)
  return events
}

export const worlds: WorldDefinition[] = [
  {
    id: 'wanderer',
    name: 'Wanderer',
    playable: true,
    Camp: WandererCamp,
    Panel: WandererPanel,
    Journal: WandererJournal,
    Atlas: WandererAtlas,
    Scene: WandererScene,
    preloadScene,
    onCredit: creditSession,
    weekRecap,
    suggestedMs,
    canStart,
    destinationName,
    nextDestinationName,
    startBlockedHint: 'Pick a place',
  },
  // Still to come. For now they are lights on the ridge beyond the camp (wanderer/camp.ts).
  { id: 'little-worlds', name: 'Little Worlds', playable: false },
  { id: 'observatory', name: 'Observatory', playable: false },
]
