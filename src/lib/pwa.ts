import { registerSW } from 'virtual:pwa-register'

export type UpdateFn = (reloadPage?: boolean) => Promise<void>

let updateFn: UpdateFn | null = null
const listeners = new Set<(available: boolean) => void>()
let updateReady = false

export function initPwa(): void {
  if (typeof window === 'undefined') return
  try {
    updateFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        updateReady = true
        listeners.forEach((fn) => fn(true))
      },
      onOfflineReady() {
        window.dispatchEvent(new CustomEvent('evora:offline-ready'))
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return
        // Gently check for a new build every 30 minutes while open.
        setInterval(() => {
          if (navigator.onLine) registration.update().catch(() => undefined)
        }, 30 * 60 * 1000)
      },
      onRegisterError(error) {
        console.warn('[EVORA] Service worker registration failed', error)
      },
    })
  } catch (error) {
    console.warn('[EVORA] PWA disabled in this environment', error)
  }
}

export function applyUpdate(): void {
  void updateFn?.(true)
}

export function onUpdateAvailable(fn: (available: boolean) => void): () => void {
  listeners.add(fn)
  if (updateReady) fn(true)
  return () => listeners.delete(fn)
}
