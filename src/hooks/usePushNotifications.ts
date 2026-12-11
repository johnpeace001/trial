import { useCallback, useEffect, useState } from 'react'
import { hasVapidPublicKey } from '@/lib/env'
import {
  detectPushSupport,
  deviceLabel,
  getExistingSubscription,
  notificationPermission,
  requestNotificationPermission,
  subscribeToPush,
  unsubscribeFromPush,
  type PushSupport,
} from '@/lib/push'
import { useApp } from '@/state/AppContext'

export interface PushState {
  support: PushSupport
  permission: NotificationPermission | 'unsupported'
  subscribed: boolean
  busy: boolean
  vapidConfigured: boolean
}

export function usePushNotifications() {
  const { user, backend, backendKind, refresh } = useApp()
  const [state, setState] = useState<PushState>({
    support: 'supported',
    permission: 'default',
    subscribed: false,
    busy: false,
    vapidConfigured: hasVapidPublicKey,
  })

  useEffect(() => {
    const support = detectPushSupport()
    setState((s) => ({ ...s, support, permission: notificationPermission() }))
    void getExistingSubscription().then((sub) =>
      setState((s) => ({ ...s, subscribed: Boolean(sub) })),
    )
  }, [])

  const enable = useCallback(async (): Promise<{ ok: boolean; message?: string }> => {
    if (!user) return { ok: false, message: 'Please sign in again.' }
    setState((s) => ({ ...s, busy: true }))
    try {
      // Always take the explicit permission step first — a user gesture.
      const permission = await requestNotificationPermission()
      setState((s) => ({ ...s, permission }))
      if (permission !== 'granted') {
        return { ok: false, message: 'Notifications were not allowed on this device.' }
      }
      if (!hasVapidPublicKey || backendKind === 'device') {
        // No push credentials or no server: permission is real, delivery is local.
        setState((s) => ({ ...s, subscribed: true }))
        return {
          ok: true,
          message:
            'Notifications are allowed on this device. Background delivery needs push keys configured on the server.',
        }
      }
      const serialised = await subscribeToPush()
      await backend.savePushSubscription(user.id, {
        endpoint: serialised.endpoint,
        p256dh: serialised.keys.p256dh,
        auth: serialised.keys.auth,
        user_agent: navigator.userAgent,
        device_label: deviceLabel(),
        is_active: true,
        last_success_at: null,
        failure_count: 0,
      })
      await backend.syncScheduledReminders(user.id, {
        id: user.id,
        email: user.email,
        preferred_name: '',
        avatar_url: null,
        avatar_path: null,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        regularity: 'unknown',
        typical_cycle_length: null,
        typical_period_length: null,
        last_period_start: null,
        onboarded: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }, [])
      setState((s) => ({ ...s, subscribed: true }))
      await refresh()
      return { ok: true, message: 'Reminders are active on this device.' }
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Could not enable reminders.',
      }
    } finally {
      setState((s) => ({ ...s, busy: false }))
    }
  }, [backend, backendKind, refresh, user])

  const disable = useCallback(async () => {
    if (!user) return
    setState((s) => ({ ...s, busy: true }))
    try {
      const endpoint = await unsubscribeFromPush()
      if (endpoint && backendKind === 'supabase') {
        await backend.removePushSubscription(user.id, endpoint)
      }
      setState((s) => ({ ...s, subscribed: false }))
    } finally {
      setState((s) => ({ ...s, busy: false }))
    }
  }, [backend, backendKind, user])

  const sendTest = useCallback(async (): Promise<{ ok: boolean; message?: string }> => {
    setState((s) => ({ ...s, busy: true }))
    try {
      await backend.sendTestNotification(user?.id ?? '', null)
      return { ok: true, message: 'Test notification sent.' }
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Could not send the test.',
      }
    } finally {
      setState((s) => ({ ...s, busy: false }))
    }
  }, [backend, user])

  return { ...state, enable, disable, sendTest }
}
