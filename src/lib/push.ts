/**
 * Browser side of the push notification system.
 * The VAPID *public* key is safe to ship; the private key only ever exists in
 * Netlify's function environment.
 */

import { ApiError } from './http'
import { resolveVapidPublicKey } from './vapid'

export type PushSupport =
  | 'supported'
  | 'requires-install'
  | 'insecure-context'
  | 'unsupported-browser'

export function detectPushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported-browser'
  if (!('serviceWorker' in navigator)) return 'unsupported-browser'
  if (!('PushManager' in window)) {
    // iOS gives no PushManager until the PWA is installed to the home screen.
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent)
    return isIos ? 'requires-install' : 'unsupported-browser'
  }
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
    return 'insecure-context'
  }
  return 'supported'
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') {
    throw new ApiError('This browser does not support notifications.', 400, 'unsupported')
  }
  return Notification.requestPermission()
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i)
  return output
}

export interface SerialisedSubscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export function serialiseSubscription(sub: PushSubscription): SerialisedSubscription {
  const json = sub.toJSON()
  return {
    endpoint: sub.endpoint,
    keys: {
      p256dh: json.keys?.p256dh ?? '',
      auth: json.keys?.auth ?? '',
    },
  }
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration()
  if (existing) return navigator.serviceWorker.ready
  await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  return navigator.serviceWorker.ready
}

export async function getExistingSubscription(): Promise<PushSubscription | null> {
  if (detectPushSupport() !== 'supported') return null
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration) return null
    return await registration.pushManager.getSubscription()
  } catch {
    return null
  }
}

export async function subscribeToPush(): Promise<SerialisedSubscription> {
  if (detectPushSupport() !== 'supported') {
    throw new ApiError(
      'Push notifications are not available in this browser yet. On iPhone, add EVORA to your Home Screen first.',
      400,
      'push_unsupported',
    )
  }
  const vapidKey = await resolveVapidPublicKey()
  if (!vapidKey) {
    throw new ApiError(
      'Push keys are not configured on this deployment yet. Add VITE_VAPID_PUBLIC_KEY (or VAPID_PUBLIC_KEY in Netlify) to enable real reminders.',
      400,
      'missing_vapid',
    )
  }
  const permission = await requestNotificationPermission()
  if (permission !== 'granted') {
    throw new ApiError(
      'Notifications are blocked. You can allow them in your browser settings.',
      400,
      'permission_denied',
    )
  }
  const registration = await getRegistration()
  const existing = await registration.pushManager.getSubscription()
  if (existing) return serialiseSubscription(existing)

  const key = urlBase64ToUint8Array(vapidKey)
  try {
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key as unknown as BufferSource,
    })
    return serialiseSubscription(subscription)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Subscription failed'
    throw new ApiError(message, 400, 'subscribe_failed')
  }
}

export async function unsubscribeFromPush(): Promise<string | null> {
  const sub = await getExistingSubscription()
  if (!sub) return null
  const endpoint = sub.endpoint
  await sub.unsubscribe()
  return endpoint
}

export function deviceLabel(): string {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua)) return 'Apple device'
  if (/Android/.test(ua)) return 'Android device'
  if (/Macintosh/.test(ua)) return 'Mac'
  if (/Windows/.test(ua)) return 'Windows PC'
  return 'This device'
}

export async function syncExistingSubscription(): Promise<SerialisedSubscription | null> {
  const sub = await getExistingSubscription()
  return sub ? serialiseSubscription(sub) : null
}
