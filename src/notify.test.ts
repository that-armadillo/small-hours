import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { notifyIfHidden } from './notify'
import swSource from './sw.js?raw'

const page = vi.fn()
const show = vi.fn()
let registration: unknown

beforeEach(() => {
  page.mockReset()
  show.mockReset().mockResolvedValue(undefined)
  registration = { active: {}, showNotification: show }
  class FakeNotification {
    static permission = 'granted'
    constructor(...args: unknown[]) {
      page(...args)
    }
  }
  vi.stubGlobal('window', { Notification: FakeNotification })
  vi.stubGlobal('Notification', FakeNotification)
  vi.stubGlobal('document', { visibilityState: 'hidden' })
  vi.stubGlobal('location', { href: 'http://app/#/session' })
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => registration } })
})
afterEach(() => vi.unstubAllGlobals())

it('notifies through the service worker when there is one', async () => {
  await notifyIfHidden('Title', 'Body', 'tag')
  expect(show).toHaveBeenCalledWith('Title', expect.objectContaining({ body: 'Body', tag: 'tag', data: 'http://app/#/session' }))
  expect(page).not.toHaveBeenCalled()
})

it('uses a page notification without a worker, or when the worker fails', async () => {
  registration = undefined
  await notifyIfHidden('Title', 'Body', 'tag')
  expect(page).toHaveBeenCalledTimes(1)
  registration = { active: {}, showNotification: show.mockRejectedValue(new Error('no')) }
  await notifyIfHidden('Title', 'Body', 'tag')
  expect(page).toHaveBeenCalledTimes(2)
})

it('stays quiet while the page is visible', async () => {
  vi.stubGlobal('document', { visibilityState: 'visible' })
  await notifyIfHidden('Title', 'Body', 'tag')
  expect(show).not.toHaveBeenCalled()
  expect(page).not.toHaveBeenCalled()
})

it('a click focuses the page that sent it, then any page, then opens the app', async () => {
  const handlers: Record<string, (e: unknown) => void> = {}
  let pages: { url: string; focus: () => void }[] = []
  const openWindow = vi.fn()
  const self = {
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
    clients: { matchAll: async () => pages, openWindow },
  }
  new Function('self', swSource.replace('__VERSION__', '"test"').replace('__FILES__', '[]'))(self)
  const click = async () => {
    let done: unknown
    handlers.notificationclick({ notification: { data: 'http://app/#/session', close: () => {} }, waitUntil: (p: unknown) => (done = p) })
    await done
  }
  const other = { url: 'http://app/#/history', focus: vi.fn() }
  const sender = { url: 'http://app/#/session', focus: vi.fn() }
  pages = [other, sender]
  await click()
  expect(sender.focus).toHaveBeenCalledTimes(1)
  expect(other.focus).not.toHaveBeenCalled()
  pages = [other]
  await click()
  expect(other.focus).toHaveBeenCalledTimes(1)
  pages = []
  await click()
  expect(openWindow).toHaveBeenCalledWith('/')
})
