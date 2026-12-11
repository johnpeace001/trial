import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

// jsdom lacks a few platform APIs EVORA touches.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
;(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub
;(globalThis as unknown as { matchMedia: unknown }).matchMedia = (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})
;(globalThis as unknown as { scrollTo: unknown }).scrollTo = () => {}

// jsdom has no IndexedDB — exercise the graceful "no cache" path with plain
// async functions (not vi.fn), so `vi.restoreAllMocks()` between tests cannot
// blank them out.
vi.mock('@/lib/idb', () => ({
  cacheLaunchPhoto: async () => undefined,
  readCachedLaunchPhoto: async () => null,
  readCachedLaunchPhotoBlob: async () => null,
  clearLaunchPhoto: async () => undefined,
  setMeta: async () => undefined,
  getMeta: async () => null,
  deleteMeta: async () => undefined,
}))

