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

/** Shows a notification only while the page is hidden; a visible page already shows what happened. */
export function notifyIfHidden(title: string, body: string, tag: string) {
  if (!supported() || Notification.permission !== 'granted' || document.visibilityState !== 'hidden') return
  try {
    const n = new Notification(title, { body, tag, icon: '/icon-192.png' })
    n.onclick = () => {
      window.focus()
      n.close()
    }
  } catch {
    // Some browsers (Android Chrome) only allow notifications from a service worker. Nothing else to do.
  }
}
