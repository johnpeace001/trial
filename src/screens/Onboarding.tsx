import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  CalendarDays,
  Camera,
  Check,
  Clock,
  Globe2,
  Image as ImageIcon,
  Loader2,
  Lock,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { LogoMark } from '@/components/Brand'
import { SelectChip } from '@/components/ui/Chip'
import { Disclaimer, PrivacyNote } from '@/components/ui/Misc'
import { Toggle } from '@/components/ui/Toggle'
import { useApp, type OnboardingPayload } from '@/state/AppContext'
import { useToast } from '@/state/toast'
import { preparePortrait } from '@/lib/image'
import { addDays, guessTimeZone, todayISO, zoneOffsetLabel } from '@shared/dates'
import { usePushNotifications } from '@/hooks/usePushNotifications'
import { deviceLabel } from '@/lib/push'
import { hasVapidPublicKey } from '@/lib/env'

const STEPS = ['You', 'Your cycle', 'Reminders'] as const

export function OnboardingScreen() {
  const { profile, user, completeOnboarding, backend, backendKind, signOut } = useApp()
  const toast = useToast()
  const push = usePushNotifications()

  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [name, setName] = useState(profile?.preferred_name ?? '')
  const [photo, setPhoto] = useState<{ blob: Blob; file: File; previewUrl: string } | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const [lastStart, setLastStart] = useState(todayISO())
  const [previousStarts, setPreviousStarts] = useState<string[]>([])
  const [cycleLength, setCycleLength] = useState<number | null>(null)
  const [periodLength, setPeriodLength] = useState<number>(5)
  const [regularity, setRegularity] = useState<'regular' | 'irregular' | 'unknown'>(
    (profile?.regularity as 'regular' | 'irregular' | 'unknown') ?? 'unknown',
  )

  const [remindersEnabled, setRemindersEnabled] = useState(true)
  const [privacy, setPrivacy] = useState<'gentle' | 'detailed'>('gentle')
  const [timezone, setTimezone] = useState(profile?.timezone || guessTimeZone())
  const [reminderHour, setReminderHour] = useState(9)
  const [permissionBusy, setPermissionBusy] = useState(false)
  const [permissionResult, setPermissionResult] = useState<string | null>(null)
  const [subscription, setSubscription] = useState<OnboardingPayload['subscription']>(null)

  const timeZones = useMemo(() => {
    const base = [
      'Africa/Lagos',
      'Africa/Nairobi',
      'Africa/Johannesburg',
      'Africa/Accra',
      'Africa/Cairo',
      'Europe/London',
      'Europe/Paris',
      'Europe/Lisbon',
      'America/New_York',
      'America/Chicago',
      'America/Los_Angeles',
      'America/Sao_Paulo',
      'Asia/Dubai',
      'Asia/Kolkata',
      'Asia/Singapore',
      'Asia/Tokyo',
      'Australia/Sydney',
      'UTC',
    ]
    const current = timezone
    return current && !base.includes(current) ? [current, ...base] : base
  }, [timezone])

  useEffect(() => {
    if (!name && profile?.preferred_name) setName(profile.preferred_name)
  }, [profile?.preferred_name, name])

  const pickPhoto = async (file: File) => {
    setPhotoBusy(true)
    setError(null)
    try {
      const prepared = await preparePortrait(file)
      setPhoto({ blob: prepared.blob, file: prepared.file, previewUrl: prepared.previewUrl })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That photograph could not be used.')
    } finally {
      setPhotoBusy(false)
    }
  }

  const askForNotifications = async () => {
    setPermissionBusy(true)
    setPermissionResult(null)
    try {
      const result = await push.enable()
      setPermissionResult(result.message ?? null)
      if (result.ok) {
        setRemindersEnabled(true)
        if (backendKind === 'supabase' && hasVapidPublicKey) {
          const sub = await import('@/lib/push').then((m) => m.getExistingSubscription())
          if (sub) {
            const json = sub.toJSON()
            setSubscription({
              endpoint: sub.endpoint,
              keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
              deviceLabel: deviceLabel(),
              userAgent: navigator.userAgent,
            })
          }
        } else {
          setSubscription({
            endpoint: 'local-device',
            keys: { p256dh: '', auth: '' },
            deviceLabel: deviceLabel(),
            userAgent: navigator.userAgent,
          })
        }
      }
    } finally {
      setPermissionBusy(false)
    }
  }

  const next = () => {
    setError(null)
    if (step === 0 && !name.trim()) {
      setError('Please tell us what to call you — you can change it later.')
      return
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }

  const finish = async () => {
    setBusy(true)
    setError(null)
    try {
      await completeOnboarding({
        preferredName: name,
        timezone,
        lastPeriodStart: lastStart || null,
        previousStarts: previousStarts.filter(Boolean),
        typicalCycleLength: cycleLength,
        typicalPeriodLength: periodLength,
        regularity,
        remindersEnabled,
        privacyLevel: privacy,
        reminderHour,
        photo,
        subscription: remindersEnabled ? subscription : null,
      })
      toast.push('Your space is ready')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not save your details just yet.')
    } finally {
      setBusy(false)
    }
  }

  const finishLater = async () => {
    setBusy(true)
    try {
      await backend.saveProfile(user!.id, {
        ...profile!,
        preferred_name: name.trim() || profile!.preferred_name,
        timezone,
        onboarded: true,
        last_period_start: lastStart || profile!.last_period_start,
      })
      if (photo && user) {
        await backend.uploadAvatar(user.id, photo.file)
      }
      window.location.reload()
    } catch {
      setBusy(false)
    }
  }

  return (
    <div className="relative flex min-h-[100dvh] flex-col bg-cream">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -right-24 top-[-10%] h-[320px] w-[320px] rounded-full bg-sage-mist/70 blur-[60px]" />
      </div>

      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-[480px] flex-col px-6 pb-8 pt-[calc(var(--safe-top)+1.75rem)]">
        {/* Progress */}
        <div className="flex items-center gap-2.5">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="-ml-2 grid h-9 w-9 place-items-center rounded-full text-botanical transition hover:bg-botanical/[0.06]"
              aria-label="Back"
            >
              <ArrowLeft size={19} strokeWidth={1.7} />
            </button>
          ) : (
            <>
              <LogoMark size={24} />
              {/* A new account should never feel trapped mid-setup. */}
              <button
                type="button"
                onClick={async () => {
                  await signOut()
                  toast.push('Signed out. You can finish setup whenever you return.', 'info')
                }}
                className="ml-auto text-[11px] text-ink-muted underline decoration-botanical/20 underline-offset-4 transition hover:text-botanical"
              >
                Sign out
              </button>
            </>
          )}
          <div className="flex flex-1 gap-1.5">
            {STEPS.map((label, i) => (
              <div key={label} className="flex-1">
                <div
                  className={`h-[3px] rounded-full transition-colors duration-500 ${
                    i <= step ? 'bg-botanical' : 'bg-botanical/12'
                  }`}
                />
              </div>
            ))}
          </div>
          <span className="w-9 text-right text-[10.5px] tabular text-ink-muted">
            {step + 1}/{STEPS.length}
          </span>
        </div>

        <div key={step} className="mt-8 flex-1 animate-rise">
          {step === 0 && (
            <StepYou
              name={name}
              setName={setName}
              photo={photo}
              setPhoto={setPhoto}
              photoBusy={photoBusy}
              onPick={pickPhoto}
              fileRef={fileRef}
            />
          )}

          {step === 1 && (
            <StepCycle
              lastStart={lastStart}
              setLastStart={setLastStart}
              previousStarts={previousStarts}
              setPreviousStarts={setPreviousStarts}
              cycleLength={cycleLength}
              setCycleLength={setCycleLength}
              periodLength={periodLength}
              setPeriodLength={setPeriodLength}
              regularity={regularity}
              setRegularity={setRegularity}
            />
          )}

          {step === 2 && (
            <StepReminders
              remindersEnabled={remindersEnabled}
              setRemindersEnabled={setRemindersEnabled}
              privacy={privacy}
              setPrivacy={setPrivacy}
              timezone={timezone}
              setTimezone={setTimezone}
              timeZones={timeZones}
              reminderHour={reminderHour}
              setReminderHour={setReminderHour}
              permissionBusy={permissionBusy}
              permissionResult={permissionResult}
              onAskPermission={askForNotifications}
            />
          )}
        </div>

        {error && (
          <p role="alert" className="mb-2 rounded-2xl bg-terracotta/[0.08] px-4 py-2.5 text-[12px] text-terracotta-deep">
            {error}
          </p>
        )}

        <div className="mt-6 space-y-2.5">
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={next} className="btn-primary w-full">
              Continue <ArrowRight size={16} />
            </button>
          ) : (
            <button type="button" onClick={finish} disabled={busy} className="btn-primary w-full">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <>
                Enter my space <Check size={16} />
              </>}
            </button>
          )}
          <button
            type="button"
            onClick={step === STEPS.length - 1 ? finishLater : () => setStep(STEPS.length - 1)}
            className="w-full py-1 text-center text-[12px] text-ink-muted underline decoration-botanical/20 underline-offset-4 transition hover:text-botanical"
          >
            {step === STEPS.length - 1 ? 'Finish these details later' : 'Skip for now'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Step 1 ─────────────────────────────────────────────────────── */

function StepYou({
  name,
  setName,
  photo,
  setPhoto,
  photoBusy,
  onPick,
  fileRef,
}: {
  name: string
  setName(v: string): void
  photo: { blob: Blob; file: File; previewUrl: string } | null
  setPhoto(v: null): void
  photoBusy: boolean
  onPick(file: File): void
  fileRef: React.RefObject<HTMLInputElement>
}) {
  return (
    <div>
      <p className="eyebrow mb-2">A little about you</p>
      <h1 className="display-xl">Let’s make this yours.</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
        EVORA greets you by name and can open with your portrait — kept private to your account.
      </p>

      <div className="mt-7 flex justify-center">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="group relative grid h-[132px] w-[132px] place-items-center overflow-hidden rounded-full border border-botanical/10 bg-sage-mist/60 transition hover:border-botanical/25"
          aria-label="Add a profile photograph"
        >
          {photo?.previewUrl ? (
            <>
              <img src={photo.previewUrl} alt="" className="h-full w-full object-cover" />
              <span className="absolute inset-0 grid place-items-center bg-botanical/45 text-cream opacity-0 transition group-hover:opacity-100">
                <Camera size={22} />
              </span>
            </>
          ) : photoBusy ? (
            <Loader2 className="animate-spin text-botanical/70" />
          ) : (
            <span className="flex flex-col items-center gap-1.5 text-botanical/70">
              <ImageIcon size={22} strokeWidth={1.5} />
              <span className="text-[10.5px] uppercase tracking-[0.14em]">Add portrait</span>
            </span>
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onPick(file)
            e.target.value = ''
          }}
        />
      </div>
      {photo?.previewUrl && (
        <div className="mt-3 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setPhoto(null)}
            className="inline-flex items-center gap-1 text-[11.5px] text-ink-muted transition hover:text-terracotta-deep"
          >
            <Trash2 size={12} /> Remove
          </button>
        </div>
      )}

      <div className="mt-7">
        <label htmlFor="ob-name" className="field-label">
          Preferred name
        </label>
        <input
          id="ob-name"
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Ada"
          maxLength={40}
          autoComplete="given-name"
        />
        <p className="mt-1.5 text-[11.5px] text-ink-muted">
          Just what you’d like EVORA to call you — a first name or a nickname.
        </p>
      </div>

      <div className="mt-6">
        <PrivacyNote>
          Your photograph is compressed on this device, stored in a private bucket, and cached
          locally for the launch screen. It is never placed in public code, and never served from a
          public URL.
        </PrivacyNote>
      </div>
    </div>
  )
}

/* ── Step 2 ─────────────────────────────────────────────────────── */

function StepCycle(props: {
  lastStart: string
  setLastStart(v: string): void
  previousStarts: string[]
  setPreviousStarts(v: string[]): void
  cycleLength: number | null
  setCycleLength(v: number | null): void
  periodLength: number
  setPeriodLength(v: number): void
  regularity: 'regular' | 'irregular' | 'unknown'
  setRegularity(v: 'regular' | 'irregular' | 'unknown'): void
}) {
  const {
    lastStart,
    setLastStart,
    previousStarts,
    setPreviousStarts,
    cycleLength,
    setCycleLength,
    periodLength,
    setPeriodLength,
    regularity,
    setRegularity,
  } = props

  const estimatedPrev = (n: number) => addDays(lastStart || todayISO(), -29 * (n + 1))

  return (
    <div>
      <p className="eyebrow mb-2">Your cycle, honestly</p>
      <h1 className="display-xl">Where are you now?</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
        Start with your most recent period. Everything else is optional — EVORA reads the pattern
        from what you record, not from an assumption.
      </p>

      <div className="mt-6 space-y-4">
        <div>
          <label htmlFor="ob-last" className="field-label">
            Most recent period started
          </label>
          <div className="relative">
            <CalendarDays size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              id="ob-last"
              type="date"
              className="field pl-10 tabular"
              value={lastStart}
              max={todayISO()}
              onChange={(e) => setLastStart(e.target.value)}
            />
          </div>
        </div>

        <div>
          <span className="field-label">Previous start dates (optional)</span>
          <div className="space-y-2">
            {previousStarts.map((value, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  type="date"
                  className="field flex-1 tabular"
                  value={value}
                  max={addDays(lastStart || todayISO(), -1)}
                  onChange={(e) => {
                    const next = [...previousStarts]
                    next[index] = e.target.value
                    setPreviousStarts(next)
                  }}
                />
                <button
                  type="button"
                  onClick={() => setPreviousStarts(previousStarts.filter((_, i) => i !== index))}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-muted transition hover:bg-terracotta/[0.08] hover:text-terracotta-deep"
                  aria-label="Remove date"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          {previousStarts.length < 5 && (
            <button
              type="button"
              onClick={() => setPreviousStarts([...previousStarts, estimatedPrev(previousStarts.length)])}
              className="mt-2 text-[12px] text-botanical underline decoration-botanical/25 underline-offset-4 transition hover:text-botanical-800"
            >
              + Add another start date
            </button>
          )}
          <p className="mt-2 text-[11.5px] leading-relaxed text-ink-muted">
            Two or more dates let EVORA estimate your own rhythm. Rough memories are completely fine.
          </p>
        </div>

        <div>
          <span className="field-label">Are your cycles generally…</span>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['regular', 'Regular'],
                ['irregular', 'Irregular'],
                ['unknown', 'I’m not sure yet'],
              ] as const
            ).map(([key, label]) => (
              <SelectChip key={key} selected={regularity === key} onClick={() => setRegularity(key)}>
                {label}
              </SelectChip>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ob-cycle" className="field-label">
              Typical cycle
            </label>
            <div className="relative">
              <input
                id="ob-cycle"
                type="number"
                inputMode="numeric"
                min={15}
                max={90}
                placeholder="e.g. 29"
                value={cycleLength ?? ''}
                onChange={(e) => {
                  const n = e.target.value ? Number(e.target.value) : null
                  setCycleLength(n && n >= 15 && n <= 90 ? n : n)
                }}
                className="field pr-14 tabular"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11.5px] text-ink-muted">
                days
              </span>
            </div>
          </div>
          <div>
            <label htmlFor="ob-period" className="field-label">
              Period length
            </label>
            <div className="relative">
              <input
                id="ob-period"
                type="number"
                inputMode="numeric"
                min={1}
                max={14}
                value={periodLength}
                onChange={(e) => setPeriodLength(Math.min(14, Math.max(1, Number(e.target.value) || 1)))}
                className="field pr-14 tabular"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11.5px] text-ink-muted">
                days
              </span>
            </div>
          </div>
        </div>
        <p className="text-[11.5px] text-ink-muted">
          Not everyone runs on 28 days — leave the cycle length blank if you are unsure.
        </p>
      </div>
    </div>
  )
}

/* ── Step 3 ─────────────────────────────────────────────────────── */

function StepReminders(props: {
  remindersEnabled: boolean
  setRemindersEnabled(v: boolean): void
  privacy: 'gentle' | 'detailed'
  setPrivacy(v: 'gentle' | 'detailed'): void
  timezone: string
  setTimezone(v: string): void
  timeZones: string[]
  reminderHour: number
  setReminderHour(v: number): void
  permissionBusy: boolean
  permissionResult: string | null
  onAskPermission(): void
}) {
  const {
    remindersEnabled,
    setRemindersEnabled,
    privacy,
    setPrivacy,
    timezone,
    setTimezone,
    timeZones,
    reminderHour,
    setReminderHour,
    permissionBusy,
    permissionResult,
    onAskPermission,
  } = props

  return (
    <div>
      <p className="eyebrow mb-2">Gentle reminders</p>
      <h1 className="display-xl">A soft nudge beforehand.</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
        EVORA can send a quiet notification at least a day before your period is estimated to
        begin. You decide the wording, the time and whether it happens at all.
      </p>

      <div className="mt-6 space-y-4">
        <div className="card p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex gap-3">
              <span className="mt-0.5 grid h-8 w-8 place-items-center rounded-full bg-sage-mist text-botanical">
                <BellRing size={15} strokeWidth={1.7} />
              </span>
              <div>
                <p className="text-[13.5px] font-medium text-ink">Period reminders</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">
                  24 hours before the estimated start.
                </p>
              </div>
            </div>
            <Toggle checked={remindersEnabled} onChange={setRemindersEnabled} label="Period reminders" />
          </div>
        </div>

        {remindersEnabled && (
          <>
            <div>
              <span className="field-label">How should the notification read?</span>
              <div className="space-y-2">
                {(
                  [
                    [
                      'gentle',
                      'Private & gentle',
                      '“A gentle reminder from EVORA. Take a little time for yourself today.”',
                    ],
                    [
                      'detailed',
                      'Clear about the period',
                      '“Your period is estimated in about 1 day.” Shows on your lock screen.',
                    ],
                  ] as const
                ).map(([key, label, copy]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPrivacy(key)}
                    aria-pressed={privacy === key}
                    className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                      privacy === key
                        ? 'border-botanical/40 bg-sage-mist/60'
                        : 'border-botanical/10 bg-porcelain hover:border-botanical/20'
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                        privacy === key ? 'border-botanical bg-botanical' : 'border-botanical/25'
                      }`}
                    >
                      {privacy === key && <Check size={10} className="text-cream" strokeWidth={3} />}
                    </span>
                    <span>
                      <span className="block text-[12.5px] font-medium text-ink">{label}</span>
                      <span className="mt-0.5 block text-[11.5px] leading-relaxed text-ink-soft">
                        {copy}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ob-tz" className="field-label">
                  <span className="inline-flex items-center gap-1.5">
                    <Globe2 size={12} /> Time zone
                  </span>
                </label>
                <select
                  id="ob-tz"
                  className="field pr-8 text-[13px]"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {timeZones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10.5px] text-ink-muted">{zoneOffsetLabel(timezone)}</p>
              </div>
              <div>
                <label htmlFor="ob-hour" className="field-label">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={12} /> Time of day
                  </span>
                </label>
                <select
                  id="ob-hour"
                  className="field pr-8 text-[13px]"
                  value={reminderHour}
                  onChange={(e) => setReminderHour(Number(e.target.value))}
                >
                  {Array.from({ length: 24 }).map((_, h) => (
                    <option key={h} value={h}>
                      {h === 0 ? '12 am' : h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10.5px] text-ink-muted">Local time</p>
              </div>
            </div>

            <div className="rounded-3xl border border-botanical/10 bg-porcelain p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-botanical text-cream">
                  <Lock size={14} strokeWidth={1.7} />
                </span>
                <div className="flex-1">
                  <p className="text-[12.5px] font-medium text-ink">Allow notifications</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">
                    Your browser will ask for permission. Nothing is sent until you agree.
                  </p>
                  <button
                    type="button"
                    onClick={onAskPermission}
                    disabled={permissionBusy}
                    className="btn-secondary mt-3 w-full py-2.5 text-[12.5px]"
                  >
                    {permissionBusy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                    Enable on this device
                  </button>
                  {permissionResult && (
                    <p className="mt-2 text-[11px] leading-relaxed text-botanical/80">{permissionResult}</p>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        <Disclaimer>
          Reminders refer to an <em>estimated</em> date. EVORA never promises that menstruation will
          begin at a predicted time, and predictions must not be used as contraception.
        </Disclaimer>
      </div>
    </div>
  )
}
