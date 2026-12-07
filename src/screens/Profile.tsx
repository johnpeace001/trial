import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Bell,
  BellOff,
  BellRing,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Download,
  FileJson,
  FileText,
  Share2,
  Globe2,
  History,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Moon,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { ScreenHeader } from '@/components/ui/SheetHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Sheet, ConfirmDialog } from '@/components/ui/Sheet'
import { Toggle, SettingRow } from '@/components/ui/Toggle'
import { SelectChip } from '@/components/ui/Chip'
import { TextField } from '@/components/ui/Field'
import { Disclaimer, PrivacyNote, Pill } from '@/components/ui/Misc'
import { useApp } from '@/state/AppContext'
import { useToast } from '@/state/toast'
import { usePushNotifications } from '@/hooks/usePushNotifications'
import { useInstallPrompt } from '@/hooks/useInstallPrompt'
import { preparePortrait } from '@/lib/image'
import { openSummary } from '@/lib/summary'
import { ShareManager } from '@/components/app/ShareManager'
import { APP_BUILD_STAMP, APP_FEATURES, APP_VERSION, isBackendConfigured } from '@/lib/env'
import { formatLongDate, formatShortDate, guessTimeZone, zoneOffsetLabel } from '@shared/dates'
import { reminderCopy } from '@shared/notifications'
import type { PrivacyLevel } from '@shared/types'

export function ProfileScreen() {
  const {
    profile,
    user,
    avatarUrl,
    preferences,
    notifications,
    subscriptions,
    saveProfile,
    savePreferences,
    uploadPortrait,
    removePortrait,
    signOut,
    today,
    prediction,
    dailyLogs,
    cycleEntries,
    backendKind,
    backend,
  } = useApp()
  const toast = useToast()
  const push = usePushNotifications()
  const install = useInstallPrompt()
  const params = useSearchParams()[0]

  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)

  const [nameOpen, setNameOpen] = useState(false)
  const [nameDraft, setNameDraft] = useState(profile?.preferred_name ?? '')
  const [notifOpen, setNotifOpen] = useState(params.get('section') === 'notifications')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [signOutOpen, setSignOutOpen] = useState(false)
  const [removePhotoOpen, setRemovePhotoOpen] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)

  useEffect(() => {
    if (params.get('section') === 'notifications') setNotifOpen(true)
  }, [params])

  useEffect(() => {
    setNameDraft(profile?.preferred_name ?? '')
  }, [profile?.preferred_name])

  const pickPhoto = async (file: File) => {
    setPhotoBusy(true)
    setPhotoError(null)
    try {
      const prepared = await preparePortrait(file)
      setPreviewUrl(prepared.previewUrl)
      setPreviewOpen(true)
      await uploadPortrait(prepared.file)
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'That photograph could not be used.')
    } finally {
      setPhotoBusy(false)
    }
  }

  const openDoctorSummary = () => {
    const opened = openSummary({
      profile,
      prediction,
      logs: dailyLogs,
      cycles: cycleEntries,
      today,
    })
    if (!opened) {
      toast.push('Allow pop-ups for this site to open the summary', 'error')
    }
  }

  const exportData = async () => {
    setExporting(true)
    try {
      const { exportUserData } = await import('@/lib/exportData')
      await exportUserData()
      toast.push('Your data export is downloading')
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Export failed', 'error')
    } finally {
      setExporting(false)
    }
  }

  const deleteEverything = async () => {
    try {
      await backend.deleteAllData(user!.id)
      await signOut()
      toast.push('All data erased from this account', 'info')
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not delete data', 'error')
    }
  }

  const toggleReminders = async (enabled: boolean) => {
    setToggling(true)
    try {
      await savePreferences({ reminders_enabled: enabled })
      toast.push(enabled ? 'Reminders on' : 'Reminders off', 'info')
    } catch {
      toast.push('Could not update reminders', 'error')
    } finally {
      setToggling(false)
    }
  }

  const enablePush = async () => {
    const result = await push.enable()
    toast.push(result.message ?? (result.ok ? 'Reminders active' : 'Could not enable'), result.ok ? 'success' : 'error')
    if (result.ok) await savePreferences({ push_enabled: true, reminders_enabled: true })
  }

  const disablePush = async () => {
    await push.disable()
    await savePreferences({ push_enabled: false })
    toast.push('Device notifications turned off', 'info')
  }

  const sendTest = async () => {
    const result = await push.sendTest()
    toast.push(result.message ?? 'Test sent', result.ok ? 'success' : 'error')
  }

  const copy = reminderCopy(
    (preferences?.privacy_level ?? 'gentle') as PrivacyLevel,
    null,
    today,
  )

  return (
    <>
      <div className="screen screen-pad-bottom">
        <ScreenHeader eyebrow="Your space" title="Profile" />

        {/* Portrait card */}
        <section className="relative overflow-hidden rounded-[2rem] border border-botanical/[0.08] bg-gradient-to-b from-sage-veil to-porcelain p-5 shadow-soft">
          <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-sage-mist/70 blur-2xl" />
          <div className="relative flex items-center gap-4">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="group relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-full ring-1 ring-botanical/10 ring-offset-2 ring-offset-sage-veil"
              aria-label="Change profile photograph"
            >
              <Avatar src={avatarUrl} name={profile?.preferred_name ?? 'You'} size={76} ownerId={user?.id} ring={false} />
              <span className="absolute inset-0 grid place-items-center bg-botanical/50 text-cream opacity-0 transition group-hover:opacity-100 group-active:opacity-100">
                {photoBusy ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="font-display text-[1.4rem] leading-tight text-botanical">
                {profile?.preferred_name}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-ink-muted">
                <Mail size={11} /> {user?.email}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Pill tone="sand">
                  <Lock size={9} /> private
                </Pill>
                {backendKind === 'supabase' ? (
                  <Pill tone="sage">synced</Pill>
                ) : (
                  <Pill tone="sand">this device</Pill>
                )}
              </div>
            </div>
          </div>

          <div className="relative mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={photoBusy}
              className="btn-secondary flex-1 py-2.5 text-[12px]"
            >
              {photoBusy ? <Loader2 size={13} className="animate-spin" /> : <ImageIcon size={13} />}
              {avatarUrl ? 'Replace portrait' : 'Add portrait'}
            </button>
            {avatarUrl && (
              <button
                type="button"
                onClick={() => setRemovePhotoOpen(true)}
                className="btn-ghost px-3 py-2.5 text-[12px] text-ink-muted hover:text-terracotta-deep"
                aria-label="Remove portrait"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
          {photoError && <p className="mt-2 text-[11.5px] text-terracotta-deep">{photoError}</p>}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void pickPhoto(file)
              e.target.value = ''
            }}
          />
          <p className="relative mt-2.5 text-[10.5px] leading-relaxed text-ink-muted">
            Your portrait appears on the EVORA launch screen and is cached privately on this device.
          </p>
        </section>

        {/* Reminders summary */}
        <section className="mt-4">
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            className="flex w-full items-center gap-3 rounded-3xl border border-botanical/[0.08] bg-porcelain p-4 text-left shadow-soft transition active:scale-[0.995]"
          >
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                preferences?.reminders_enabled ? 'bg-sage-mist text-botanical' : 'bg-botanical/[0.05] text-ink-muted'
              }`}
            >
              {preferences?.reminders_enabled ? <BellRing size={16} /> : <BellOff size={16} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-medium text-ink">
                {preferences?.reminders_enabled ? 'Reminders on' : 'Reminders off'}
              </span>
              <span className="mt-0.5 block truncate text-[10.5px] text-ink-muted">
                {preferences?.reminders_enabled
                  ? `${preferences.lead_time_hours}h ahead · ${preferences.reminder_hour}:00 ${zoneOffsetLabel(profile?.timezone ?? 'UTC')} · ${preferences.privacy_level === 'gentle' ? 'private wording' : 'clear wording'}`
                  : 'No notifications will be sent'}
              </span>
            </span>
            <ChevronRight size={15} className="shrink-0 text-ink-muted" />
          </button>
        </section>

        {/* Settings list */}
        <section className="mt-5">
          <p className="eyebrow mb-2 px-1">Personal</p>
          <div className="divide-y divide-botanical/[0.06] rounded-3xl border border-botanical/[0.07] bg-porcelain px-4">
            <SettingRow
              icon={<UserRound size={14} />}
              title="Preferred name"
              description={profile?.preferred_name}
            >
              <button
                type="button"
                onClick={() => setNameOpen(true)}
                aria-label="Edit preferred name"
                className="text-[11.5px] font-medium text-botanical"
              >
                Edit
              </button>
            </SettingRow>
            <SettingRow
              icon={<Globe2 size={14} />}
              title="Time zone"
              description={`${profile?.timezone ?? guessTimeZone()} · ${zoneOffsetLabel(profile?.timezone ?? 'UTC')}`}
            >
              <button
                type="button"
                onClick={async () => {
                  const tz = guessTimeZone()
                  await savePreferences({ timezone: tz })
                  toast.push(`Time zone set to ${tz}`)
                }}
                aria-label="Detect my time zone"
                className="text-[11.5px] font-medium text-botanical"
              >
                Detect
              </button>
            </SettingRow>
            <SettingRow
              icon={<Smartphone size={14} />}
              title="Install EVORA"
              description={
                install.installed
                  ? 'Installed on this device'
                  : install.canInstall
                    ? 'Add to your home screen'
                    : 'Use your browser menu → Add to Home Screen'
              }
            >
              {install.installed ? (
                <Check size={15} className="text-sage-deep" />
              ) : install.canInstall ? (
                <button
                  type="button"
                  onClick={install.promptInstall}
                  className="inline-flex items-center gap-1 rounded-full bg-botanical px-3 py-1.5 text-[11px] font-medium text-cream"
                >
                  <Download size={11} /> Install
                </button>
              ) : (
                <span className="text-[10.5px] text-ink-muted">manual</span>
              )}
            </SettingRow>
          </div>
        </section>

        <section className="mt-5">
          <p className="eyebrow mb-2 px-1">Notifications</p>
          <div className="divide-y divide-botanical/[0.06] rounded-3xl border border-botanical/[0.07] bg-porcelain px-4">
            <SettingRow icon={<Bell size={14} />} title="Reminder settings" description="Timing, wording, quiet hours">
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label="Open reminder settings"
                className="text-[11.5px] font-medium text-botanical"
              >
                Open
              </button>
            </SettingRow>
            <SettingRow
              icon={<History size={14} />}
              title="Notification history"
              description={`${notifications.filter((n) => n.status === 'sent').length} sent · ${notifications.filter((n) => n.status === 'scheduled').length} scheduled`}
            >
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                aria-label="View notification history"
                className="text-[11.5px] font-medium text-botanical"
              >
                View
              </button>
            </SettingRow>
          </div>
        </section>

        <section className="mt-5">
          <p className="eyebrow mb-2 px-1">Privacy & data</p>
          <div className="space-y-2.5">
            <div className="rounded-3xl border border-botanical/[0.07] bg-porcelain p-4">
              <div className="flex items-start gap-2.5">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-sage-deep" />
                <div>
                  <p className="text-[12px] font-medium text-ink">Protected by design</p>
                  <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-ink-soft">
                    <li>· Every record belongs to your account and enforces row-level security.</li>
                    <li>· Photographs live in a private bucket, fetched with short-lived signed URLs.</li>
                    <li>· No advertising or third-party analytics trackers anywhere in EVORA.</li>
                    <li>· You can edit or delete any entry at any time.</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="divide-y divide-botanical/[0.06] rounded-3xl border border-botanical/[0.07] bg-porcelain px-4">
              <SettingRow
                icon={<Share2 size={14} />}
                title="Share with someone"
                description="A read-only view for a partner — revocable at any time"
              >
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  aria-label="Manage shared companion links"
                  className="text-[11.5px] font-medium text-botanical"
                >
                  Manage
                </button>
              </SettingRow>
              <SettingRow
                icon={<FileText size={14} />}
                title="Summary for your doctor"
                description="A one-page printable overview of your cycles"
              >
                <button
                  type="button"
                  onClick={openDoctorSummary}
                  aria-label="Open a printable summary for my doctor"
                  className="text-[11.5px] font-medium text-botanical"
                >
                  Open
                </button>
              </SettingRow>
              <SettingRow
                icon={<FileJson size={14} />}
                title="Export your data"
                description="A complete JSON copy of your records"
              >
                <button
                  type="button"
                  onClick={exportData}
                  disabled={exporting}
                  aria-label="Export my data as JSON"
                  className="text-[11.5px] font-medium text-botanical disabled:opacity-50"
                >
                  {exporting ? 'Preparing…' : 'Export'}
                </button>
              </SettingRow>
              <SettingRow
                icon={<Download size={14} />}
                title="Delete everything"
                description="Erase all records from this account"
              >
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  aria-label="Delete all my EVORA data"
                  className="text-[11.5px] font-medium text-terracotta-deep"
                >
                  Delete
                </button>
              </SettingRow>
            </div>

            <PrivacyNote>
              {isBackendConfigured
                ? 'Your account is synced to a private Supabase project. Server keys never reach the browser.'
                : 'This install keeps your records on this device only: they survive reloads and work offline, but they do not sync to another phone or browser. Export regularly, and connect Supabase for sync.'}
            </PrivacyNote>
          </div>
        </section>

        <section className="mt-5">
          <p className="eyebrow mb-2 px-1">Account</p>
          <div className="divide-y divide-botanical/[0.06] rounded-3xl border border-botanical/[0.07] bg-porcelain px-4">
            <SettingRow icon={<Lock size={14} />} title="Email" description={user?.email ?? 'Not set'} />
            <SettingRow
              icon={<LogOut size={14} />}
              title="Sign out"
              description="Your records remain saved"
            >
              <button
                type="button"
                onClick={() => setSignOutOpen(true)}
                aria-label="Sign out of EVORA"
                className="text-[11.5px] font-medium text-terracotta-deep"
              >
                Sign out
              </button>
            </SettingRow>
          </div>
        </section>

        <div className="mt-6">
          <Disclaimer>
            EVORA is a personal wellness companion, not a medical device. It does not diagnose,
            treat or prevent any condition, and its predictions are estimates only.
          </Disclaimer>
        </div>

        <div className="mt-5 text-center">
          <p className="text-[10px] uppercase tracking-[0.18em] text-ink-muted/70">
            Evora v{APP_VERSION} · feel your rhythm
          </p>
          {/* A readable build stamp. If this says anything other than the newest
              build, the browser is serving a cached shell. */}
          <p className="mt-1 text-[9.5px] tabular text-ink-muted/60">build {APP_BUILD_STAMP}</p>
          <p className="mt-0.5 text-[9px] text-ink-muted/50">{APP_FEATURES.join(' · ')}</p>
        </div>
      </div>

      {/* Name editor */}
      <Sheet open={nameOpen} onClose={() => setNameOpen(false)} title="Preferred name" description="What would you like EVORA to call you?">
        <div className="space-y-4 pb-4">
          <TextField
            label="Name"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            maxLength={40}
            autoFocus
          />
          <button
            type="button"
            className="btn-primary w-full"
            onClick={async () => {
              if (!nameDraft.trim()) return
              await saveProfile({ preferred_name: nameDraft.trim() })
              setNameOpen(false)
            }}
          >
            Save
          </button>
        </div>
      </Sheet>

      {/* Notification settings */}
      <Sheet
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Reminders"
        description="One quiet notification before your estimated period. You are in control."
      >
        <div className="space-y-5 pb-4">
          <div className="rounded-3xl border border-botanical/10 bg-porcelain p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[13px] font-medium text-ink">Period reminders</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">
                  Send at least {preferences?.lead_time_hours ?? 24} hours before the estimated
                  start date.
                </p>
              </div>
              <Toggle
                checked={Boolean(preferences?.reminders_enabled)}
                onChange={toggleReminders}
                disabled={toggling}
                label="Period reminders"
              />
            </div>
          </div>

          <div>
            <p className="field-label">Wording on your lock screen</p>
            <div className="space-y-2">
              {(
                [
                  ['gentle', 'Private & gentle', 'Nothing about periods is visible.'],
                  ['detailed', 'Clear about the period', 'States that the period is estimated soon.'],
                ] as const
              ).map(([key, label, hint]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => savePreferences({ privacy_level: key })}
                  aria-pressed={preferences?.privacy_level === key}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                    preferences?.privacy_level === key
                      ? 'border-botanical/40 bg-sage-mist/60'
                      : 'border-botanical/10 bg-porcelain'
                  }`}
                >
                  <span
                    className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                      preferences?.privacy_level === key ? 'border-botanical bg-botanical' : 'border-botanical/25'
                    }`}
                  >
                    {preferences?.privacy_level === key && <Check size={10} className="text-cream" strokeWidth={3} />}
                  </span>
                  <span>
                    <span className="block text-[12.5px] font-medium text-ink">{label}</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-soft">{hint}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-3 rounded-2xl bg-sage-mist/50 p-3">
              <p className="text-[9.5px] uppercase tracking-[0.12em] text-botanical/50">Preview</p>
              <p className="mt-1 text-[11.5px] font-medium text-botanical">{copy.title}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-soft">{copy.body}</p>
            </div>
          </div>

          <div>
            <p className="field-label">
              <Clock size={11} className="mr-1 inline" /> Delivery hour (local)
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {[7, 8, 9, 10, 12, 17, 19, 21].map((h) => (
                <SelectChip
                  key={h}
                  selected={preferences?.reminder_hour === h}
                  onClick={() => savePreferences({ reminder_hour: h })}
                  compact
                >
                  {h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`}
                </SelectChip>
              ))}
            </div>
          </div>

          <div>
            <p className="field-label">Lead time</p>
            <div className="flex flex-wrap gap-2">
              {[24, 36, 48].map((h) => (
                <SelectChip
                  key={h}
                  selected={preferences?.lead_time_hours === h}
                  onClick={() => savePreferences({ lead_time_hours: h })}
                  compact
                >
                  {h} hours
                </SelectChip>
              ))}
            </div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-ink-muted">
              A 25-hour scheduling buffer means the reminder is never late, even if a check is
              briefly delayed.
            </p>
          </div>

          <div>
            <p className="field-label">
              <Moon size={11} className="mr-1 inline" /> Quiet hours
            </p>
            <div className="flex items-center gap-2">
              <select
                aria-label="Quiet hours start"
                className="field py-2.5 text-[12.5px]"
                value={preferences?.quiet_hours_start ?? ''}
                onChange={(e) =>
                  savePreferences({
                    quiet_hours_start: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
              >
                <option value="">No quiet hours</option>
                {Array.from({ length: 24 }).map((_, h) => (
                  <option key={h} value={h}>
                    from {h === 0 ? '12 am' : h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-ink-muted">to</span>
              <select
                aria-label="Quiet hours end"
                className="field py-2.5 text-[12.5px]"
                value={preferences?.quiet_hours_end ?? ''}
                disabled={preferences?.quiet_hours_start == null}
                onChange={(e) =>
                  savePreferences({
                    quiet_hours_end: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
              >
                <option value="">—</option>
                {Array.from({ length: 24 }).map((_, h) => (
                  <option key={h} value={h}>
                    {h === 0 ? '12 am' : h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`}
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-ink-muted">
              A reminder that would land in this window is moved to the end of it, as long as you
              still get a full day’s notice.
            </p>
          </div>

          <div className="rounded-3xl border border-botanical/10 bg-porcelain p-4">
            <div className="flex items-center gap-2">
              {push.subscribed ? <BellRing size={14} className="text-botanical" /> : <Bell size={14} className="text-ink-muted" />}
              <p className="text-[12.5px] font-medium text-ink">This device</p>
              <span className="ml-auto text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                {push.permission === 'granted' ? 'allowed' : push.permission === 'denied' ? 'blocked' : 'not asked'}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-soft">
              {push.support === 'requires-install'
                ? 'On iPhone, add EVORA to your Home Screen first, then enable notifications.'
                : push.subscribed
                  ? 'This device is registered for real web push reminders.'
                  : 'Allow notifications so reminders can reach you when EVORA is closed.'}
            </p>
            <div className="mt-3 flex gap-2">
              {push.subscribed ? (
                <button type="button" onClick={disablePush} className="btn-secondary flex-1 py-2.5 text-[12px]">
                  Turn off
                </button>
              ) : (
                <button
                  type="button"
                  onClick={enablePush}
                  disabled={push.busy}
                  className="btn-primary flex-1 py-2.5 text-[12px]"
                >
                  {push.busy ? <Loader2 size={13} className="animate-spin" /> : <BellRing size={13} />}
                  Enable
                </button>
              )}
              <button
                type="button"
                onClick={sendTest}
                disabled={push.busy}
                className="btn-secondary flex-1 py-2.5 text-[12px]"
              >
                <Send size={12} /> Test
              </button>
            </div>
            {subscriptions.length > 0 && (
              <p className="mt-2 text-[10.5px] text-ink-muted">
                {subscriptions.length} device{subscriptions.length === 1 ? '' : 's'} registered
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-sand-light/30 p-3.5">
            <p className="text-[11px] leading-relaxed text-ink-soft">
              <Sparkles size={11} className="mr-1 inline text-sage-deep" />
              Reminders follow your latest estimate. If you log or correct a period, EVORA cancels
              the old reminder and schedules a new one — never sending the same reminder twice.
            </p>
          </div>
        </div>
      </Sheet>

      {/* Notification history */}
      <Sheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Notification history"
        description="Every reminder EVORA has scheduled or sent."
      >
        {notifications.length === 0 ? (
          <p className="py-8 text-center text-[12px] text-ink-soft">Nothing yet.</p>
        ) : (
          <ul className="space-y-2 pb-4">
            {notifications.map((n) => {
              const tone =
                n.status === 'sent'
                  ? 'bg-sage-mist text-botanical'
                  : n.status === 'scheduled'
                    ? 'bg-sand-light/40 text-ink-soft'
                    : n.status === 'failed'
                      ? 'bg-terracotta/12 text-terracotta-deep'
                      : 'bg-botanical/[0.05] text-ink-muted'
              return (
                <li key={n.id} className="rounded-2xl border border-botanical/[0.07] bg-porcelain p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[12px] font-medium text-ink">
                      {n.kind === 'test' ? 'Test notification' : n.title}
                    </p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] uppercase tracking-[0.08em] ${tone}`}>
                      {n.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-soft">{n.body}</p>
                  <p className="mt-1.5 text-[10px] text-ink-muted">
                    {n.status === 'sent' && n.sent_at
                      ? `Sent ${formatLongDate(n.sent_at.slice(0, 10))}`
                      : n.status === 'scheduled'
                        ? `Scheduled ${formatShortDate(n.send_at.slice(0, 10))} · for est. ${n.target_date ?? '—'}`
                        : `Est. target ${n.target_date ?? '—'}`}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </Sheet>

      {/* Portrait preview */}
      <Sheet open={previewOpen} onClose={() => setPreviewOpen(false)} title="Your launch portrait">
        {previewUrl && (
          <div className="pb-4">
            <div className="overflow-hidden rounded-3xl bg-sage-mist">
              <img src={previewUrl} alt="Your portrait preview" className="h-auto w-full object-cover" />
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-ink-soft">
              This is how EVORA will greet you on launch. It is stored privately and cached on this
              device only.
            </p>
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        open={removePhotoOpen}
        onClose={() => setRemovePhotoOpen(false)}
        title="Remove your portrait?"
        body="EVORA will return to its quiet placeholder on the launch screen. You can add a new photograph any time."
        confirmLabel="Remove portrait"
        tone="danger"
        onConfirm={async () => {
          await removePortrait()
          setPreviewUrl(null)
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete all your records?"
        body="This erases every period, check-in and notification record on this account. Your login stays active, but your history will be gone. This cannot be undone."
        confirmLabel="Erase everything"
        tone="danger"
        onConfirm={deleteEverything}
      />

      <ConfirmDialog
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="Sign out of EVORA?"
        body="Your cycle records, journal entries and preferences stay safely in your account."
        confirmLabel="Sign out"
        onConfirm={async () => {
          await signOut()
          toast.push('Signed out', 'info')
        }}
      />

      <ShareManager open={shareOpen} onClose={() => setShareOpen(false)} />

      <button type="button" className="sr-only" onClick={() => setPreviewOpen(false)} aria-hidden>
        <X size={1} />
      </button>
    </>
  )
}
