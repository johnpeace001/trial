/// <reference lib="webworker" />
/**
 * EVORA service worker.
 *  • Precaches the app shell so EVORA opens offline.
 *  • Receives real Web Push messages from the Netlify scheduled function.
 *  • Handles notification clicks and deep links back into the app.
 *  • Never caches personal data responses — only the shell and static assets.
 */
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>
}

self.skipWaiting()
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('install', () => {
  void self.skipWaiting()
})

cleanupOutdatedCaches()
// vite-plugin-pwa emits the service worker into an assets folder, so the
// precache manifest holds paths relative to the emitted sw.js.
const precacheEntries = (
  self.__WB_MANIFEST as Array<string | { url: string; revision: string | null }>
).map((entry) =>
  typeof entry === 'string'
    ? new URL(entry, self.location.href).href
    : { ...entry, url: new URL(entry.url, self.location.href).href },
)
precacheAndRoute(precacheEntries)

// App-shell navigation fallback: deep links work offline, at any route.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/api\//, /^\/\.netlify\//, /^\/auth\/callback/],
  }),
)

// Static assets — long-lived cache.
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    ['style', 'script', 'font', 'image'].includes(request.destination),
  new CacheFirst({
    cacheName: 'evora-static',
    plugins: [
      new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 }),
    ],
  }),
)

// Icons / portraits in our own origin — separately capped.
registerRoute(
  ({ url }) => url.pathname.startsWith('/icons/'),
  new StaleWhileRevalidate({ cacheName: 'evora-icons' }),
)

// Everything else same-origin (except functions) — network first, gentle fallback.
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    !url.pathname.startsWith('/api/') &&
    request.mode !== 'navigate',
  new NetworkFirst({
    cacheName: 'evora-pages',
    networkTimeoutSeconds: 4,
    plugins: [new ExpirationPlugin({ maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 7 })],
  }),
)

/* ── Web Push ─────────────────────────────────────────────────────── */

interface PushPayload {
  title?: string
  body?: string
  url?: string
  tag?: string
  kind?: string
  targetDate?: string
  icon?: string
  badge?: string
}

const DEFAULT_ICON = '/icons/pwa-192x192.png'
const DEFAULT_BADGE = '/icons/logo-64.png'

self.addEventListener('push', (event) => {
  let payload: PushPayload = {}
  try {
    payload = event.data ? (event.data.json() as PushPayload) : {}
  } catch {
    payload = { body: event.data?.text() }
  }

  const title = payload.title || 'A gentle reminder from EVORA'
  const body =
    payload.body || 'Take a little time for yourself today. Your body is worth listening to.'
  const url = payload.url || '/'
  const tag = payload.tag || 'evora-reminder'

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: payload.icon || DEFAULT_ICON,
      badge: payload.badge || DEFAULT_BADGE,
      tag,
      renotify: false,
      requireInteraction: false,
      silent: false,
      timestamp: Date.now(),
      data: { url, kind: payload.kind || 'period_reminder', targetDate: payload.targetDate },
      actions: [{ action: 'open', title: 'Open EVORA' }],
    } as NotificationOptions),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = (event.notification.data ?? {}) as { url?: string }
  const target = new URL(data.url || '/', self.location.origin).href

  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const existing = all.find((c) => 'focus' in c) as WindowClient | undefined
      if (existing) {
        await existing.focus()
        try {
          await existing.navigate(target)
        } catch {
          existing.postMessage({ type: 'EVORA_NAVIGATE', url: target })
        }
        return
      }
      await self.clients.openWindow(target)
    })(),
  )
})

self.addEventListener('pushsubscriptionchange', (event) => {
  // The browser rotated the subscription. Re-subscribe and tell the app to sync.
  event.waitUntil(
    (async () => {
      try {
        const options = (event as ExtendableEvent & { oldSubscription?: PushSubscription })
          .oldSubscription?.options
        if (!options?.applicationServerKey) return
        const fresh = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: options.applicationServerKey,
        })
        const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        all.forEach((client) =>
          client.postMessage({
            type: 'EVORA_PUSH_RESUBSCRIBED',
            subscription: fresh.toJSON(),
          }),
        )
      } catch {
        /* the app will re-subscribe on next open */
      }
    })(),
  )
})

/* ── Messages from the app ────────────────────────────────────────── */

self.addEventListener('message', (event) => {
  const data = event.data as
    | { type: 'EVORA_LOCAL_NOTIFICATION'; title?: string; body?: string; url?: string }
    | { type: 'EVORA_SKIP_WAITING' }
    | undefined

  if (!data) return

  if (data.type === 'EVORA_SKIP_WAITING') {
    void self.skipWaiting()
    return
  }

  if (data.type === 'EVORA_LOCAL_NOTIFICATION') {
    event.waitUntil(
      self.registration.showNotification(data.title || 'A gentle reminder from EVORA', {
        body: data.body || 'Take a little time for yourself today.',
        icon: DEFAULT_ICON,
        badge: DEFAULT_BADGE,
        tag: `evora-local-${Date.now()}`,
        data: { url: data.url || '/', kind: 'test' },
      } as NotificationOptions),
    )
  }
})

export {}
