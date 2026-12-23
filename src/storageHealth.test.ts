import { afterEach, describe, expect, it, vi } from 'vitest'
import { askToPersist, safeStorage, storageFailing, storagePersisted, subscribeStorage } from './storageHealth'

const memory = () => {
  const data = new Map<string, string>()
  let full = false
  const s = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new DOMException('full', 'QuotaExceededError')
      data.set(k, v)
    },
    removeItem: (k: string) => void data.delete(k),
  } as unknown as Storage
  return { s, data, fill: (v: boolean) => (full = v) }
}

describe('safeStorage', () => {
  it('swallows a failed write, flags it, and clears the flag once a write works again', () => {
    const m = memory()
    const store = safeStorage(() => m.s)
    let calls = 0
    const off = subscribeStorage(() => calls++)
    m.fill(true)
    expect(() => store.setItem('k', 'v')).not.toThrow()
    expect(storageFailing()).toBe(true)
    m.fill(false)
    store.setItem('k', 'v')
    expect(storageFailing()).toBe(false)
    expect(m.data.get('k')).toBe('v')
    expect(calls).toBe(2)
    off()
  })

  it('reads nothing, without throwing, where storage is blocked outright', () => {
    const store = safeStorage(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    expect(store.getItem('k')).toBeNull()
    expect(storageFailing()).toBe(true)
    expect(() => store.removeItem('k')).not.toThrow()
  })
})

describe('askToPersist', () => {
  afterEach(() => vi.unstubAllGlobals())
  const stub = (persisted: boolean) => {
    const persist = vi.fn(async () => true)
    vi.stubGlobal('navigator', { storage: { persisted: async () => persisted, persist } })
    return persist
  }

  it('asks after the first session, then every tenth', async () => {
    const persist = stub(false)
    for (let n = 1; n <= 21; n++) await askToPersist(n)
    expect(persist).toHaveBeenCalledTimes(3)
  })

  it('does not ask again once granted', async () => {
    const persist = stub(true)
    await askToPersist(1)
    expect(persist).not.toHaveBeenCalled()
  })

  it('stays quiet where the browser has no such API', async () => {
    vi.stubGlobal('navigator', {})
    await expect(askToPersist(1)).resolves.toBeUndefined()
    expect(await storagePersisted()).toBeUndefined()
  })
})
