import { useEffect } from 'react'
import { useApp } from '@/state/AppContext'
import { deviceLabel } from '@/lib/push'

/**
 * The browser can rotate a push subscription (pushsubscriptionchange). The
 * service worker forwards the fresh subscription here so it stays attached to
 * her account without her having to do anything.
 */
export function SyncSubscriptionWatcher() {
  const { user, backend, backendKind } = useApp()

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const handler = async (event: MessageEvent) => {
      const data = event.data as
        | { type: 'EVORA_PUSH_RESUBSCRIBED'; subscription: { endpoint: string; keys?: Record<string, string> } }
        | undefined
      if (data?.type !== 'EVORA_PUSH_RESUBSCRIBED' || !user || backendKind !== 'supabase') return
      try {
        await backend.savePushSubscription(user.id, {
          endpoint: data.subscription.endpoint,
          p256dh: data.subscription.keys?.p256dh ?? '',
          auth: data.subscription.keys?.auth ?? '',
          user_agent: navigator.userAgent,
          device_label: deviceLabel(),
          is_active: true,
          last_success_at: null,
          failure_count: 0,
        })
      } catch (error) {
        console.warn('[EVORA] Could not re-attach push subscription', error)
      }
    }
    navigator.serviceWorker.addEventListener('message', handler)
    return () => navigator.serviceWorker.removeEventListener('message', handler)
  }, [backend, backendKind, user])

  return null
}
