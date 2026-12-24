import { useSyncExternalStore } from 'react'
import { useStore } from './store'

const REDUCE = '(prefers-reduced-motion: reduce)'
const systemQuery = () => window.matchMedia(REDUCE)

/** The effective setting: the user's choice in Settings, or the system's when they follow it. */
export function reducedMotion() {
  const { motion } = useStore.getState().prefs
  return motion === 'reduce' || (motion === 'system' && systemQuery().matches)
}

/** Mirrors the setting onto <html data-reduce-motion> for the stylesheet. Call once at startup. */
export function watchMotion() {
  const apply = () => document.documentElement.toggleAttribute('data-reduce-motion', reducedMotion())
  apply()
  useStore.subscribe(apply)
  systemQuery().addEventListener('change', apply)
}

/** Whether a media query matches, kept up to date. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const q = window.matchMedia(query)
      q.addEventListener('change', cb)
      return () => q.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
  )
}

/** reducedMotion() as a hook: re-renders when either the Settings choice or the system preference changes. */
export function useReducedMotion() {
  const motion = useStore((s) => s.prefs.motion)
  const system = useMedia(REDUCE)
  return motion === 'reduce' || (motion === 'system' && system)
}
