// System notifications, best-effort. Permission is only ever asked for from a click in Settings, never out of the blue.

const supported = () => typeof window !== 'undefined' && 'Notification' in window

export type NotifyPermission = NotificationPermission | 'unsupported'

export const notifyPermission = (): NotifyPermission => (supported() ? Notification.permission : 'unsupported')

/** Asks for permission if it hasn't been decided yet. Call from a user gesture. */
export async function askToNotify(): Promise<NotifyPermission> {
  if (!supported()) return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

/**
 * Shows a notification only while the page is hidden; a visible page already shows what happened.
 * Goes through the service worker when there is one: Android Chrome allows nothing else. src/sw.js handles the click.
 */
export async function notifyIfHidden(title: string, body: string, tag: string) {
  if (!supported() || Notification.permission !== 'granted' || document.visibilityState !== 'hidden') return
  const options = { body, tag, icon: '/icon-192.png' }
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg?.active) return await reg.showNotification(title, { ...options, data: location.href })
  } catch {
    // Fall through to a plain page notification.
  }
  try {
    const n = new Notification(title, options)
    n.onclick = () => {
      window.focus()
      n.close()
    }
  } catch {
    // No worker (dev, or it was refused) in a browser that needs one. Nothing else to do.
  }
}
