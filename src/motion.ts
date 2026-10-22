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
