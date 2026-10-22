/** Reduce motion: follow the system setting, or force it on or off. */
export type Motion = 'system' | 'reduce' | 'full'

export const PRESETS = [10, 15, 25, 45, 60] as const
/** What the Start screen preselects: 'goal' is "until I arrive" when the world has a destination, else open-ended. */
export type DurationPref = 'goal' | 'open' | (typeof PRESETS)[number]

export interface Prefs {
  motion: Motion
  /** Preselected activity on the Start screen; none means "None". */
  categoryId?: string
  duration: DurationPref
}

export const DEFAULT_PREFS: Prefs = { motion: 'system', duration: 'goal' }

const MOTIONS: Motion[] = ['system', 'reduce', 'full']

/** Reads prefs from anything (an old save, an imported file) and falls back to the default for each bad field. */
export function normalizePrefs(value: unknown): Prefs {
  const v = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const duration = v.duration
  return {
    motion: MOTIONS.includes(v.motion as Motion) ? (v.motion as Motion) : DEFAULT_PREFS.motion,
    ...(typeof v.categoryId === 'string' && { categoryId: v.categoryId }),
    duration: duration === 'goal' || duration === 'open' || PRESETS.includes(duration as (typeof PRESETS)[number]) ? (duration as DurationPref) : DEFAULT_PREFS.duration,
  }
}
