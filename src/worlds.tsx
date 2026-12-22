import type { ComponentType, ReactNode } from 'react'
import type { ActiveSession, CompletedSession } from './session/engine'
import { useStore } from './store'
import { WandererAtlas } from './wanderer/AtlasView'
import { WandererCustomize } from './wanderer/CustomizeView'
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

// World registry. Shared code refers to worlds only through this list, never by hardcoded id.
export interface WorldDefinition {
  id: string
  name: string
  tagline: string
  description: string
  playable: boolean
  /** Card/banner artwork. shortcut: inline SVG, swap for real illustrations in Phase 3. */
  art: ReactNode
  /** The world's own view on its page (map, progress…). Worlds without one show a placeholder. */
  Panel?: ComponentType<PanelProps>
  /** A list of the world's discoveries, shown on its page when present. */
  Journal?: ComponentType
  /** A page of its own about past progress (e.g. the regions visited), linked from the world's page. */
  Atlas?: ComponentType
  /** Cosmetic choices, shown on its page when present. */
  Customize?: ComponentType
  /** What fills the screen during a session. Worlds without one get a plain backdrop. */
  Scene?: ComponentType<SceneProps>
  /** Fetches the Scene's heavy parts ahead of time; called when a session is about to start. Best-effort. */
  preloadScene?: () => Promise<unknown>
  /** Time needed to reach the world's current goal, offered as a session length. */
  suggestedMs?: (save: unknown) => number | undefined
  /** Whether a session may begin; worlds without it always allow one. */
  canStart?: (save: unknown) => boolean
  /** Shown when canStart is false, as the Start button label and on the start screen: what to do first. */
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

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {children}
  </svg>
)

export const worlds: WorldDefinition[] = [
  {
    id: 'wanderer',
    name: 'Wanderer',
    tagline: 'Every minute is a step.',
    description: 'A small traveler journeys through an endless fantasy landscape, uncovering maps and landmarks.',
    playable: true,
    Panel: WandererPanel,
    Journal: WandererJournal,
    Atlas: WandererAtlas,
    Customize: WandererCustomize,
    Scene: WandererScene,
    preloadScene,
    onCredit: creditSession,
    weekRecap,
    suggestedMs,
    canStart,
    destinationName,
    nextDestinationName,
    startBlockedHint: 'Choose a destination first',
    art: svg(
      <>
        <defs>
          <linearGradient id="wa-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2b2650" />
            <stop offset="0.6" stopColor="#7a4f6e" />
            <stop offset="1" stopColor="#e7a374" />
          </linearGradient>
        </defs>
        <rect width="320" height="160" fill="url(#wa-sky)" />
        <circle cx="236" cy="70" r="16" fill="#f6d39a" opacity="0.9" />
        <path d="M0 110 L50 70 L90 100 L140 55 L200 105 L250 80 L320 110 V160 H0Z" fill="#4b3f66" />
        <path d="M0 125 Q80 95 160 120 T320 115 V160 H0Z" fill="#2f4a45" />
        <path d="M0 145 Q90 120 180 140 T320 135 V160 H0Z" fill="#22362f" />
        <path d="M150 160 Q170 140 200 132 T260 122" stroke="#c9a77a" strokeWidth="3" fill="none" opacity="0.7" />
        <g transform="translate(196 116)">
          <rect x="-2" y="0" width="4" height="9" rx="1.5" fill="#f2b880" />
          <rect x="-4" y="1" width="3" height="6" rx="1" fill="#8a5a3c" />
          <circle cx="0" cy="-2" r="2.5" fill="#f3ece0" />
        </g>
        {[[40, 132], [62, 128], [280, 126], [300, 130]].map(([x, y]) => (
          <path key={x} d={`M${x} ${y} l6 -16 l6 16z`} fill="#1b2b26" />
        ))}
      </>,
    ),
  },
  {
    id: 'little-worlds',
    name: 'Little Worlds',
    tagline: 'Build something lasting.',
    description: 'Raise a village, one moment at a time.',
    playable: false,
    art: svg(
      <>
        <rect width="320" height="160" fill="#f0c98f" />
        <circle cx="70" cy="50" r="22" fill="#fbe3b4" />
        <path d="M0 120 Q160 95 320 120 V160 H0Z" fill="#8fae6b" />
        {[[90, 92], [140, 84], [195, 90]].map(([x, y], i) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <rect x="0" y="12" width="34" height="26" fill={['#e9dcc4', '#d8c3a5', '#efe2cb'][i]} />
            <path d="M-4 14 L17 -6 L38 14Z" fill={['#b4553d', '#9c4a3a', '#c06a45'][i]} />
            <rect x="13" y="24" width="8" height="14" fill="#6b4a33" />
          </g>
        ))}
      </>,
    ),
  },
  {
    id: 'observatory',
    name: 'Observatory',
    tagline: 'Look up, and keep looking.',
    description: 'Chart the stars and their quiet secrets.',
    playable: false,
    art: svg(
      <>
        <rect width="320" height="160" fill="#0f1430" />
        {[[30, 20], [80, 45], [120, 15], [170, 38], [220, 18], [270, 50], [300, 25], [60, 80], [250, 85], [150, 70]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" fill="#e8e6ff" />
        ))}
        <path d="M0 135 Q160 115 320 135 V160 H0Z" fill="#1d2448" />
        <path d="M130 130 V105 A30 30 0 0 1 190 105 V130Z" fill="#c9cde8" />
        <rect x="165" y="82" width="26" height="8" rx="3" transform="rotate(-30 165 86)" fill="#8f96c2" />
      </>,
    ),
  },
]
