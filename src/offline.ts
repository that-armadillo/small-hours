/**
 * Registers the service worker (src/sw.js), production only. A version downloaded during an earlier visit is switched to
 * here, at launch, and never later, so an update can't reload the page in the middle of a session.
 */
export function registerOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const sw = navigator.serviceWorker
  sw.register('/sw.js')
    .then((reg) => {
      if (!reg.waiting) return
      sw.addEventListener('controllerchange', () => location.reload(), { once: true })
      reg.waiting.postMessage('activate')
    })
    .catch(() => {
      // Private windows and some settings refuse it. The app works the same, just not offline.
    })
}
