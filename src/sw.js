// Service worker: keeps one complete build in a cache so the app opens offline.
// The two constants are filled in by the `offline` plugin in vite.config.ts. Plain JS: it is not part of the app's bundle.
const VERSION = __VERSION__
const FILES = __FILES__
const PREFIX = 'small-hours-'
const CACHE = PREFIX + VERSION

self.addEventListener('install', (e) => {
  // 'reload' skips the HTTP cache, so a new version never picks up an old file. One failure fails the install.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))),
  )
})

// A new version waits until the page asks for it (src/offline.ts does, at launch).
self.addEventListener('message', (e) => {
  if (e.data === 'activate') self.skipWaiting()
})

// Cache first, page included: the page and its chunks always come from the same build.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || !FILES.includes(url.pathname)) return
  e.respondWith(
    caches
      .open(CACHE)
      .then((c) => c.match(url.pathname, { ignoreVary: true }))
      .then((hit) => hit ?? fetch(e.request)),
  )
})

// Clicking a notification (src/notify.ts) returns to the page that sent it, or to any open one, or opens the app.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((pages) => {
      const page = pages.find((p) => p.url === e.notification.data) ?? pages[0]
      return page ? page.focus() : self.clients.openWindow('/')
    }),
  )
})
