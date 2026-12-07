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

// jsdom has no IndexedDB — exercise the graceful fallback path.
vi.mock('@/lib/idb', () => ({
  cacheLaunchPhoto: vi.fn().mockResolvedValue(undefined),
  readCachedLaunchPhoto: vi.fn().mockResolvedValue(null),
  readCachedLaunchPhotoBlob: vi.fn().mockResolvedValue(null),
  clearLaunchPhoto: vi.fn().mockResolvedValue(undefined),
  setMeta: vi.fn().mockResolvedValue(undefined),
  getMeta: vi.fn().mockResolvedValue(null),
  deleteMeta: vi.fn().mockResolvedValue(undefined),
}))
