import type { SkyMode } from './sky'

/** Reduce motion: follow the system setting, or force it on or off. */
export type Motion = 'system' | 'reduce' | 'full'

export const PRESETS = [10, 15, 25, 45, 60] as const
/** What the Start screen preselects: 'goal' is "until I arrive" when the world has a destination, else open-ended. */
export type DurationPref = 'goal' | 'open' | (typeof PRESETS)[number]

/** Sound levels, each 0–1. A master of 0 is off. Ambience is wind, rain, water and wildlife; footsteps are their own. */
export interface Volume {
  master: number
  ambience: number
  footsteps: number
}

/** The level the session's sound button and the old on/off switch turn sound on at. */
export const SOUND_ON = 0.8

export interface Prefs {
  motion: Motion
  /** Preselected activity on the Start screen; none means "None". */
  categoryId?: string
  duration: DurationPref
  volume: Volume
  /** Chime, and notify when the tab is hidden, when a session's time is up or an "Until I arrive" one gets there. Opt-in. */
  arrivalAlert: boolean
  /** Follow the real sun and moon, or run through a whole day every 20 minutes. */
  sky: SkyMode
  /** End of the week (its following Monday) whose recap was dismissed in History. */
  recapDismissed?: number
  /** When a save file was last exported, and when Home's backup reminder was last dismissed. */
  lastExportAt?: number
  backupDismissedAt?: number
}

export const DEFAULT_VOLUME: Volume = { master: 0, ambience: 1, footsteps: 1 }
export const DEFAULT_PREFS: Prefs = { motion: 'system', duration: 'goal', volume: DEFAULT_VOLUME, arrivalAlert: false, sky: 'real' }

const level = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback)

function normalizeVolume(value: unknown): Volume {
  const v = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  return {
    master: level(v.master, DEFAULT_VOLUME.master),
    ambience: level(v.ambience, DEFAULT_VOLUME.ambience),
    footsteps: level(v.footsteps, DEFAULT_VOLUME.footsteps),
  }
}

const time = (key: 'recapDismissed' | 'lastExportAt' | 'backupDismissedAt', v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? { [key]: v } : {})

const MOTIONS: Motion[] = ['system', 'reduce', 'full']

/** Reads prefs from anything (an old save, an imported file) and falls back to the default for each bad field. */
export function normalizePrefs(value: unknown): Prefs {
  const v = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const duration = v.duration
  return {
    motion: MOTIONS.includes(v.motion as Motion) ? (v.motion as Motion) : DEFAULT_PREFS.motion,
    ...(typeof v.categoryId === 'string' && { categoryId: v.categoryId }),
    duration: duration === 'goal' || duration === 'open' || PRESETS.includes(duration as (typeof PRESETS)[number]) ? (duration as DurationPref) : DEFAULT_PREFS.duration,
    volume: normalizeVolume(v.volume),
    arrivalAlert: v.arrivalAlert === true,
    sky: v.sky === 'fast' ? 'fast' : DEFAULT_PREFS.sky,
    ...time('recapDismissed', v.recapDismissed),
    ...time('lastExportAt', v.lastExportAt),
    ...time('backupDismissedAt', v.backupDismissedAt),
  }
}
