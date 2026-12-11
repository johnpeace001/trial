import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Droplet, Loader2, Minus, Plus, Trash2 } from 'lucide-react'
import type { CycleEntry, FlowIntensity } from '@shared/types'
import { Sheet } from '@/components/ui/Sheet'
import { SelectChip } from '@/components/ui/Chip'
import { TextArea } from '@/components/ui/Field'
import { Toggle } from '@/components/ui/Toggle'
import { addDays, formatLongDate, todayISO } from '@shared/dates'
import { useApp } from '@/state/AppContext'
import { useToast } from '@/state/toast'

interface PeriodSheetProps {
  open: boolean
  onClose(): void
  /** Prefill start date (e.g. tapping a calendar day). */
  defaultDate?: string | null
  /** Edit an existing period instead of adding one. */
  entry?: CycleEntry | null
  /** Open already switched into spotting mode. */
  startAsSpotting?: boolean
}

const FLOWS: { key: FlowIntensity; label: string }[] = [
  { key: 'light', label: 'Light' },
  { key: 'medium', label: 'Medium' },
  { key: 'heavy', label: 'Heavy' },
]

export function PeriodSheet({ open, onClose, defaultDate, entry, startAsSpotting = false }: PeriodSheetProps) {
  const { saveCycleEntry, deleteCycleEntry, profile, today } = useApp()
  const toast = useToast()

  const [start, setStart] = useState(defaultDate ?? today)
  const [end, setEnd] = useState<string | null>(null)
  const [flow, setFlow] = useState<FlowIntensity>('medium')
  const [spotting, setSpotting] = useState(false)
  const [notes, setNotes] = useState('')
  const [ongoing, setOngoing] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setConfirmDelete(false)
    if (entry) {
      setStart(entry.start_date)
      setEnd(entry.end_date)
      setOngoing(!entry.end_date)
      setFlow(entry.flow)
      setSpotting(entry.is_spotting)
      setNotes(entry.notes ?? '')
    } else {
      setStart(defaultDate ?? today)
      const typical = profile?.typical_period_length ?? 5
      setEnd(addDays(defaultDate ?? today, typical - 1))
      setOngoing(false)
      setFlow(startAsSpotting ? 'light' : 'medium')
      setSpotting(startAsSpotting)
      setNotes('')
    }
  }, [open, entry, defaultDate, profile?.typical_period_length, startAsSpotting, today])

  const duration = useMemo(() => {
    if (!end) return null
    const a = new Date(start).getTime()
    const b = new Date(end).getTime()
    if (Number.isNaN(a) || Number.isNaN(b)) return null
    return Math.round((b - a) / 86_400_000) + 1
  }, [start, end])

  const save = async () => {
    setError(null)
    if (!start) {
      setError('Please choose the day your period started.')
      return
    }
    if (start > today) {
      setError('A recorded period cannot start in the future.')
      return
    }
    if (!spotting && !ongoing && end && end < start) {
      setError('The final day cannot be before the first day.')
      return
    }
    if (duration !== null && duration > 14) {
      setError('A single period over 14 days is unusual — please check the dates.')
      return
    }
    setBusy(true)
    try {
      await saveCycleEntry({
        id: entry?.id ?? `new-${Date.now()}`,
        user_id: profile?.id ?? '',
        start_date: start,
        // Spotting gets a duration too; only an ongoing period stays open.
        end_date: spotting ? end : ongoing ? null : end,
        flow,
        is_spotting: spotting,
        notes: notes.trim() || null,
        created_at: entry?.created_at ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      toast.push(entry ? 'Period updated' : spotting ? 'Spotting recorded' : 'Period recorded')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that entry.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!entry) return
    setBusy(true)
    try {
      await deleteCycleEntry(entry.id)
      toast.push('Entry removed', 'info')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove that entry.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={entry ? 'Edit this period' : spotting ? 'Record spotting' : 'Log a period'}
      description={
        entry
          ? 'Changes recalculate your estimate immediately.'
          : 'Your recorded dates always take priority over predictions.'
      }
    >
      <div className="space-y-5 pb-4">
        <div className="rounded-3xl border border-botanical/10 bg-porcelain p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-sage-mist text-botanical">
                <Droplet size={14} strokeWidth={1.8} />
              </span>
              <div>
                <p className="text-[12.5px] font-medium text-ink">This is spotting</p>
                <p className="text-[10.5px] text-ink-muted">Spotting never starts a new cycle</p>
              </div>
            </div>
            <Toggle checked={spotting} onChange={setSpotting} label="This is spotting" />
          </div>
        </div>

        <div>
          <label htmlFor="period-start" className="field-label">
            {spotting ? 'First day of spotting' : 'First day of flow'}
          </label>
          <div className="relative">
            <CalendarDays size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              id="period-start"
              type="date"
              value={start}
              max={today}
              onChange={(e) => setStart(e.target.value)}
              className="field pl-10 tabular"
            />
          </div>
        </div>

        {!spotting && (
          <>
            <div className="rounded-3xl border border-botanical/10 bg-porcelain p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[12.5px] font-medium text-ink">Still bleeding today</p>
                  <p className="text-[10.5px] text-ink-muted">Add the final day later</p>
                </div>
                <Toggle
                  checked={ongoing}
                  onChange={(v) => {
                    setOngoing(v)
                    if (!v) setEnd(addDays(start, (profile?.typical_period_length ?? 5) - 1))
                  }}
                  label="Still bleeding today"
                />
              </div>
            </div>

            {!ongoing && (
              <div>
                <label htmlFor="period-end" className="field-label">
                  Final day of flow
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="period-end"
                    type="date"
                    value={end ?? ''}
                    min={start}
                    max={today}
                    onChange={(e) => setEnd(e.target.value)}
                    className="field tabular"
                  />
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEnd((e) => addDays(e ?? start, -1))}
                      className="grid h-9 w-9 place-items-center rounded-full border border-botanical/12 text-botanical transition hover:bg-sage-mist"
                      aria-label="One day earlier"
                    >
                      <Minus size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEnd((e) => addDays(e ?? start, 1))}
                      className="grid h-9 w-9 place-items-center rounded-full border border-botanical/12 text-botanical transition hover:bg-sage-mist"
                      aria-label="One day later"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
                {duration !== null && (
                  <p className="mt-1.5 text-[11.5px] text-ink-muted">
                    {duration} day{duration === 1 ? '' : 's'} of flow
                  </p>
                )}
              </div>
            )}
          </>
        )}

        <div>
          <span className="field-label">Flow intensity</span>
          <div className="flex gap-2">
            {FLOWS.map((option) => (
              <SelectChip
                key={option.key}
                selected={flow === option.key}
                onClick={() => setFlow(option.key)}
                tone="terracotta"
              >
                <span className="flex items-center gap-1">
                  {Array.from({ length: option.key === 'light' ? 1 : option.key === 'medium' ? 2 : 3 }).map(
                    (_, i) => (
                      <span
                        key={i}
                        className={`h-1.5 w-1.5 rounded-full ${
                          flow === option.key ? 'bg-porcelain' : 'bg-terracotta/60'
                        }`}
                      />
                    ),
                  )}
                  {option.label}
                </span>
              </SelectChip>
            ))}
          </div>
        </div>

        <TextArea
          label="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Anything worth remembering about this cycle…"
          maxLength={400}
        />

        {error && (
          <p role="alert" className="rounded-2xl bg-terracotta/[0.08] px-3.5 py-2.5 text-[12px] text-terracotta-deep">
            {error}
          </p>
        )}

        <div className="space-y-2.5">
          <button type="button" onClick={save} disabled={busy} className="btn-primary w-full">
            {busy ? <Loader2 size={16} className="animate-spin" /> : 'Save entry'}
          </button>

          {entry && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex w-full items-center justify-center gap-1.5 py-2 text-[12px] text-ink-muted transition hover:text-terracotta-deep"
            >
              <Trash2 size={13} /> Remove this entry
            </button>
          )}
          {entry && confirmDelete && (
            <div className="rounded-2xl border border-terracotta/25 bg-terracotta/[0.06] p-3.5">
              <p className="text-[12px] leading-relaxed text-terracotta-deep">
                Remove the period starting {formatLongDate(entry.start_date)}? Your predictions will
                recalculate from the remaining records.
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
