import { useSyncExternalStore } from 'react'
import { useStore } from './store'

const systemQuery = () => window.matchMedia('(prefers-reduced-motion: reduce)')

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

const onSystemChange = (cb: () => void) => {
  const q = systemQuery()
  q.addEventListener('change', cb)
  return () => q.removeEventListener('change', cb)
}

/** reducedMotion() as a hook: re-renders when either the Settings choice or the system preference changes. */
export function useReducedMotion() {
  const motion = useStore((s) => s.prefs.motion)
  const system = useSyncExternalStore(onSystemChange, () => systemQuery().matches)
  return motion === 'reduce' || (motion === 'system' && system)
}
