/**
 * Web Push delivery. The VAPID private key exists only in this server runtime.
 */
import webpush from 'web-push'

let configured = false

export function isPushConfigured(): boolean {
  return Boolean(
    process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT,
  )
}

export function configureWebPush(): void {
  if (configured) return
  const publicKey = process.env.VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_SUBJECT || 'mailto:hello@evora.app'

  if (!publicKey || !privateKey) {
    throw new Error('VAPID keys are not configured. Run `npx web-push generate-vapid-keys`.')
  }
  webpush.setVapidDetails(subject, publicKey, privateKey)
  configured = true
}

export interface StoredSubscription {
  endpoint: string
  p256dh: string
  auth: string
}

export interface PushPayload {
  title: string
  body: string
  url?: string
  tag?: string
  kind?: string
  targetDate?: string | null
}

export type SendOutcome =
  | { ok: true }
  | { ok: false; expired: boolean; message: string }

/**
 * Send one notification. 404/410 means the browser dropped the subscription —
 * callers deactivate that row instead of retrying forever.
 */
export async function sendPush(
  subscription: StoredSubscription,
  payload: PushPayload,
): Promise<SendOutcome> {
  configureWebPush()
  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify({
        title: payload.title,
        body: payload.body,
        url: payload.url || '/',
        tag: payload.tag || 'evora-reminder',
        kind: payload.kind || 'period_reminder',
        targetDate: payload.targetDate ?? null,
        icon: '/icons/pwa-192x192.png',
        badge: '/icons/logo-64.png',
      }),
      { TTL: 60 * 60 * 26, urgency: 'normal' },
    )
    return { ok: true }
  } catch (error) {
    const err = error as { statusCode?: number; message?: string; body?: string }
    const expired = err.statusCode === 404 || err.statusCode === 410
    return {
      ok: false,
      expired,
      message: err.body || err.message || 'Push delivery failed',
    }
  }
}
