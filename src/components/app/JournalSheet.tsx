import { useEffect, useState } from 'react'
import { Droplet, Loader2, Minus, Move, Plus, Trash2 } from 'lucide-react'
import type { DailyLog, DigestionKey, LibidoLevel, MoodKey, SleepQuality, SymptomKey } from '@shared/types'
import { Sheet } from '@/components/ui/Sheet'
import { SelectChip } from '@/components/ui/Chip'
import { ScaleSlider } from '@/components/ui/Slider'
import { TextArea } from '@/components/ui/Field'
import {
  CRAMP_LABELS,
  EMPTY_LOG,
  ENERGY_LABELS,
  FLOW_LABELS,
  FLOW_OPTIONS,
  MOODS,
  PAIN_LABELS,
  SYMPTOMS,
  hasContent,
} from '@shared/journal'
import {
  DIGESTION_OPTIONS,
  LIBIDO_OPTIONS,
  SLEEP_MAX,
  SLEEP_QUALITIES,
  STRESS_LABELS,
  SUPPLEMENT_SUGGESTIONS,
  WATER_MAX,
} from '@shared/lifestyle'
import { formatLongDate, relativeDayLabel } from '@shared/dates'
import { useApp } from '@/state/AppContext'
import { useToast } from '@/state/toast'

interface JournalSheetProps {
  open: boolean
  onClose(): void
  date: string
  existing?: DailyLog | null
}

type Draft = Omit<DailyLog, 'id' | 'user_id' | 'created_at' | 'updated_at'>

export function JournalSheet({ open, onClose, date, existing }: JournalSheetProps) {
  const { saveDailyLog, deleteDailyLog, profile, today } = useApp()
  const toast = useToast()

  const [draft, setDraft] = useState<Draft>({ ...EMPTY_LOG, log_date: date })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setConfirmDelete(false)
    if (existing) {
      const { id, user_id, created_at, updated_at, ...rest } = existing
      void id
      void user_id
      void created_at
      void updated_at
      setDraft({ ...rest, symptoms: rest.symptoms ?? [] })
    } else {
      setDraft({ ...EMPTY_LOG, log_date: date })
    }
  }, [open, existing, date])

  const patch = (next: Partial<Draft>) => setDraft((d) => ({ ...d, ...next }))

  const toggleSymptom = (key: SymptomKey) => {
    const option = SYMPTOMS.find((s) => s.key === key)
    const present = draft.symptoms.includes(key)
    const symptoms = present ? draft.symptoms.filter((s) => s !== key) : [...draft.symptoms, key]
    const fieldPatch: Partial<Draft> = {}
    if (option?.field) fieldPatch[option.field] = !present
    patch({ symptoms, ...fieldPatch })
  }

  const save = async () => {
    setError(null)
    if (!hasContent(draft)) {
      setError('Add at least one observation, or close this sheet to leave the day blank.')
      return
    }
    setBusy(true)
    try {
      await saveDailyLog({
        ...draft,
        id: existing?.id ?? `new-${Date.now()}`,
        user_id: profile?.id ?? '',
        created_at: existing?.created_at ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      toast.push(existing ? 'Entry updated' : 'Today, recorded')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your entry.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!existing) return
    setBusy(true)
    try {
      await deleteDailyLog(existing.id)
      toast.push('Entry removed', 'info')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the entry.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={existing ? 'Edit check-in' : 'Daily check-in'}
      description={`${relativeDayLabel(date, today)} · ${formatLongDate(date)}`}
    >
      <div className="space-y-6 pb-4">
        {/* Mood */}
        <section>
          <p className="field-label">Mood</p>
          <div className="grid grid-cols-3 gap-2">
            {MOODS.map((mood) => {
              const selected = draft.mood === mood.key
              return (
                <button
                  key={mood.key}
                  type="button"
                  onClick={() => patch({ mood: selected ? null : (mood.key as MoodKey) })}
                  aria-pressed={selected}
                  aria-label={`Mood: ${mood.label}`}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border py-3 transition-all duration-200 active:scale-[0.97] ${
                    selected
                      ? 'border-botanical bg-botanical text-cream shadow-[0_6px_16px_-10px_rgba(69,91,73,0.8)]'
                      : 'border-botanical/10 bg-porcelain text-ink-soft hover:border-botanical/25'
                  }`}
                >
                  <span className="font-display text-[20px] leading-none">{mood.glyph}</span>
                  <span className="text-[11px] font-medium">{mood.label}</span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Energy & pain */}
        <section className="space-y-5">
          <ScaleSlider
            label="Energy"
            value={draft.energy}
            onChange={(v) => patch({ energy: v })}
            labels={ENERGY_LABELS}
          />
          <ScaleSlider
            label="Cramps"
            value={draft.cramps}
            onChange={(v) => patch({ cramps: v })}
            min={0}
            max={4}
            labels={CRAMP_LABELS}
          />
          <ScaleSlider
            label="Pain intensity"
            value={draft.pain}
            onChange={(v) => patch({ pain: v })}
            min={0}
            max={5}
            labels={PAIN_LABELS}
          />
        </section>

        {/* Flow */}
        <section>
          <p className="field-label">Flow</p>
          <div className="flex gap-2">
            {FLOW_OPTIONS.map((option) => (
              <SelectChip
                key={option.key}
                selected={draft.flow === option.key}
                onClick={() => patch({ flow: option.key })}
                tone="terracotta"
                compact
              >
                <span className="flex items-center gap-1">
                  {Array.from({ length: Math.max(option.dots, 1) }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 w-1.5 rounded-full ${
                        option.dots === 0
                          ? 'border border-current opacity-40'
                          : draft.flow === option.key
                            ? 'bg-porcelain'
                            : 'bg-terracotta/60'
                      }`}
                    />
                  ))}
                  {option.label}
                </span>
              </SelectChip>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-ink-muted">
            {FLOW_LABELS[(draft.flow ?? 'none') as keyof typeof FLOW_LABELS]}
          </p>
        </section>

        {/* Symptoms */}
        <section>
          <p className="field-label">Symptoms</p>
          <div className="flex flex-wrap gap-2">
            {SYMPTOMS.map((symptom) => {
              const active =
                draft.symptoms.includes(symptom.key) ||
                (symptom.field ? Boolean(draft[symptom.field]) : false)
              return (
                <SelectChip
                  key={symptom.key}
                  selected={active}
                  onClick={() => toggleSymptom(symptom.key)}
                  compact
                >
                  {symptom.label}
                </SelectChip>
              )
            })}
          </div>
        </section>

        {/* ── Daily life ──────────────────────────────────────────────
            Everything below is optional. It exists so patterns like "low sleep
            before heavy days" become visible over time. */}
        <section className="rounded-[1.5rem] border border-botanical/[0.07] bg-sage-mist/35 p-4">
          <div className="flex items-baseline justify-between">
            <p className="field-label !mb-0">Daily life</p>
            <span className="text-[10.5px] uppercase tracking-[0.14em] text-ink-muted">Optional</span>
          </div>

          {/* Water */}
          <div className="mt-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[12.5px] text-ink-soft">
                <Droplet size={13} className="text-botanical" /> Water
              </span>
              <span className="tabular text-[12.5px] text-botanical">
                {draft.water_glasses ?? 0} {draft.water_glasses === 1 ? 'glass' : 'glasses'}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {Array.from({ length: WATER_MAX + 1 }, (_, n) => {
                const filled = (draft.water_glasses ?? 0) > n
                return (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n} glasses of water`}
                    aria-pressed={(draft.water_glasses ?? 0) === n}
                    onClick={() => patch({ water_glasses: n === 0 ? null : n })}
                    className="group flex h-7 w-[22px] items-end justify-center rounded-md border border-botanical/10 transition active:scale-90"
                  >
                    <span
                      className={`mb-[3px] w-[3.5px] rounded-full transition-all duration-300 ${
                        filled ? 'h-[15px] bg-botanical/70' : 'h-[5px] bg-botanical/20'
                      }`}
                    />
                  </button>
                )
              })}
            </div>
          </div>

          {/* Sleep */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] text-ink-soft">Sleep</span>
              <span className="tabular text-[12.5px] text-botanical">
                {draft.sleep_hours != null ? `${draft.sleep_hours}h` : '—'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={SLEEP_MAX}
              step={0.5}
              value={draft.sleep_hours ?? 0}
              aria-label="Hours slept"
              onChange={(e) => {
                const v = Number(e.target.value)
                patch({ sleep_hours: v === 0 ? null : v })
              }}
              className="range-sage mt-2 w-full"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SLEEP_QUALITIES.map((option) => (
                <SelectChip
                  key={option.key}
                  selected={draft.sleep_quality === option.key}
                  compact
                  onClick={() =>
                    patch({
                      sleep_quality: draft.sleep_quality === option.key ? null : (option.key as SleepQuality),
                    })
                  }
                >
                  {option.label}
                </SelectChip>
              ))}
            </div>
          </div>

          {/* Stress */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] text-ink-soft">Stress</span>
              <span className="text-[12.5px] text-botanical">
                {draft.stress ? STRESS_LABELS[draft.stress - 1] : '—'}
              </span>
            </div>
            <div className="mt-2 flex gap-1.5">
              {[1, 2, 3, 4, 5].map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-label={`Stress level ${level}, ${STRESS_LABELS[level - 1]}`}
                  aria-pressed={draft.stress === level}
                  onClick={() => patch({ stress: draft.stress === level ? null : level })}
                  className={`h-9 flex-1 rounded-xl border text-[11px] transition-all duration-300 ${
                    (draft.stress ?? 0) >= level
                      ? 'border-transparent bg-botanical/15 text-botanical'
                      : 'border-botanical/10 bg-porcelain/60 text-ink-muted'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          {/* Movement */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[12.5px] text-ink-soft">
                <Move size={13} className="text-botanical" /> Movement
              </span>
              <span className="tabular text-[12.5px] text-botanical">
                {draft.movement_minutes ? `${draft.movement_minutes} min` : '—'}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[0, 15, 30, 45, 60, 90].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  aria-pressed={(draft.movement_minutes ?? 0) === mins}
                  onClick={() => patch({ movement_minutes: mins === 0 ? null : mins })}
                  className={`rounded-full border px-3 py-1.5 text-[11.5px] transition-all duration-300 ${
                    (draft.movement_minutes ?? 0) === mins
                      ? 'border-transparent bg-botanical text-cream'
                      : 'border-botanical/12 bg-porcelain/70 text-ink-soft'
                  }`}
                >
                  {mins === 0 ? 'None' : `${mins}m`}
                </button>
              ))}
            </div>
          </div>

          {/* Digestion + libido */}
          <div className="mt-5 grid gap-4">
            <div>
              <span className="text-[12.5px] text-ink-soft">Digestion</span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DIGESTION_OPTIONS.map((option) => (
                  <SelectChip
                    key={option.key}
                    selected={draft.digestion === option.key}
                    compact
                    onClick={() =>
                      patch({
                        digestion: draft.digestion === option.key ? null : (option.key as DigestionKey),
                      })
                    }
                  >
                    {option.label}
                  </SelectChip>
                ))}
              </div>
            </div>
            <div>
              <span className="text-[12.5px] text-ink-soft">Libido</span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {LIBIDO_OPTIONS.map((option) => (
                  <SelectChip
                    key={option.key}
                    selected={draft.libido === option.key}
                    compact
                    onClick={() =>
                      patch({ libido: draft.libido === option.key ? null : (option.key as LibidoLevel) })
                    }
                  >
                    {option.label}
                  </SelectChip>
                ))}
              </div>
            </div>
          </div>

          {/* Supplements */}
          <div className="mt-5">
            <span className="text-[12.5px] text-ink-soft">Supplements or medication</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[...new Set([...SUPPLEMENT_SUGGESTIONS, ...(draft.supplements ?? [])])].map((name) => {
                const active = (draft.supplements ?? []).includes(name)
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      patch({
                        supplements: active
                          ? (draft.supplements ?? []).filter((s) => s !== name)
                          : [...(draft.supplements ?? []), name],
                      })
                    }
                    className={`rounded-full border px-3 py-1.5 text-[11.5px] transition-all duration-300 ${
                      active
                        ? 'border-transparent bg-botanical text-cream'
                        : 'border-botanical/12 bg-porcelain/70 text-ink-soft'
                    }`}
                  >
                    {name}
                  </button>
                )
              })}
            </div>
            <SupplementInput
              onAdd={(name) =>
                patch({ supplements: [...new Set([...(draft.supplements ?? []), name])] })
              }
            />
          </div>

          {/* Weight */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] text-ink-soft">Weight</span>
              <span className="tabular text-[12.5px] text-botanical">
                {draft.weight_kg != null ? `${draft.weight_kg} kg` : 'Not recorded'}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease weight by 0.5 kg"
                onClick={() =>
                  patch({
                    weight_kg:
                      draft.weight_kg == null
                        ? null
                        : Math.max(30, Math.round((draft.weight_kg - 0.5) * 10) / 10),
                  })
                }
                className="grid h-9 w-9 place-items-center rounded-xl border border-botanical/12 bg-porcelain/70 text-ink-soft transition active:scale-90"
              >
                <Minus size={13} />
              </button>
              <button
                type="button"
                onClick={() => patch({ weight_kg: draft.weight_kg == null ? 68 : null })}
                className="flex-1 rounded-xl border border-botanical/12 bg-porcelain/70 py-2 text-[11.5px] text-ink-muted transition hover:text-ink-soft"
              >
                {draft.weight_kg == null ? 'Add weight' : 'Clear'}
              </button>
              <button
                type="button"
                aria-label="Increase weight by 0.5 kg"
                onClick={() =>
                  patch({
                    weight_kg:
                      draft.weight_kg == null
                        ? 68
                        : Math.min(250, Math.round((draft.weight_kg + 0.5) * 10) / 10),
                  })
                }
                className="grid h-9 w-9 place-items-center rounded-xl border border-botanical/12 bg-porcelain/70 text-ink-soft transition active:scale-90"
              >
                <Plus size={13} />
              </button>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-ink-muted">
              Private to you. Never shared, never required.
            </p>
          </div>
        </section>

        {/* Notes */}
        <TextArea
          label="A note to yourself"
          value={draft.notes ?? ''}
          onChange={(e) => patch({ notes: e.target.value })}
          placeholder="How did today feel? Anything you want to remember?"
          maxLength={800}
          hint="Visible only to you."
        />

        {error && (
          <p role="alert" className="rounded-2xl bg-terracotta/[0.08] px-3.5 py-2.5 text-[12px] text-terracotta-deep">
            {error}
          </p>
        )}

        <div className="space-y-2.5">
          <button type="button" onClick={save} disabled={busy} className="btn-primary w-full">
            {busy ? <Loader2 size={16} className="animate-spin" /> : existing ? 'Update entry' : 'Save check-in'}
          </button>
          {existing && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex w-full items-center justify-center gap-1.5 py-2 text-[12px] text-ink-muted transition hover:text-terracotta-deep"
            >
              <Trash2 size={13} /> Remove this entry
            </button>
          )}
          {existing && confirmDelete && (
            <div className="rounded-2xl border border-terracotta/25 bg-terracotta/[0.06] p-3.5">
              <p className="text-[12px] leading-relaxed text-terracotta-deep">
                Remove this check-in permanently? This cannot be undone.
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={remove} className="btn-terracotta flex-1 py-2.5 text-[12.5px]">
                  Remove
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="btn-ghost flex-1 py-2.5 text-[12.5px]"
                >
                  Keep it
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Sheet>
  )
}

/** Free-text supplement entry, so the suggestions are never a cage. */
function SupplementInput({ onAdd }: { onAdd(name: string): void }) {
  const [value, setValue] = useState('')
  const commit = () => {
    const name = value.trim().slice(0, 32)
    if (!name) return
    onAdd(name)
    setValue('')
  }
  return (
    <div className="mt-2 flex gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit()
          }
        }}
        placeholder="Something else…"
        aria-label="Add a supplement or medication"
        maxLength={32}
        className="flex-1 rounded-xl border border-botanical/12 bg-porcelain/70 px-3 py-2 text-[12px] text-ink placeholder:text-ink-muted/70 focus:border-botanical/40 focus:outline-none"
      />
      <button
        type="button"
        onClick={commit}
        disabled={!value.trim()}
        aria-label="Add supplement"
        className="grid h-9 w-9 place-items-center rounded-xl bg-botanical/10 text-botanical transition disabled:opacity-40 active:scale-90"
      >
        <Plus size={14} />
      </button>
    </div>
  )
}
