import { useEffect, useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import type { DailyLog, MoodKey, SymptomKey } from '@shared/types'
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
