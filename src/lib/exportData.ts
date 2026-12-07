import { api } from './http'
import { getSupabase } from './supabase'
import { isBackendConfigured } from './env'
import { createBackend } from './backend'

/**
 * Download a full copy of her own records.
 * Connected deployments stream the server-side export (the authoritative
 * record); demonstration mode builds the same shape from local storage.
 */
export async function exportUserData(): Promise<void> {
  if (isBackendConfigured) {
    const supabase = getSupabase()
    const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } }
    const token = data.session?.access_token
    if (!token) throw new Error('Please sign in again to export.')
    const response = await fetch('/api/export-data', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) throw new Error('The export could not be prepared. Please try again.')
    const blob = await response.blob()
    triggerDownload(blob, `evora-export-${new Date().toISOString().slice(0, 10)}.json`)
    return
  }

  const backend = createBackend()
  const session = await backend.getSession()
  if (!session.user) throw new Error('Please sign in again to export.')
  const [profile, cycles, logs, prefs, notifications] = await Promise.all([
    backend.getProfile(session.user.id),
    backend.listCycleEntries(session.user.id),
    backend.listDailyLogs(session.user.id),
    backend.getNotificationPreferences(session.user.id),
    backend.listScheduledNotifications(session.user.id),
  ])
  const payload = {
    application: 'EVORA',
    mode: 'demonstration',
    exportedAt: new Date().toISOString(),
    note: 'Fictional demonstration data. Predictions are estimates, never medical advice.',
    profile,
    cycle_entries: cycles,
    daily_logs: logs,
    notification_preferences: prefs,
    notifications,
  }
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `evora-demo-export-${new Date().toISOString().slice(0, 10)}.json`,
  )
  void api
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}
