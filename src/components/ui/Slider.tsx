import { useId } from 'react'

interface SliderProps {
  value: number | null
  onChange(value: number | null): void
  min?: number
  max?: number
  labels: string[]
  label: string
  /** Render a "not set" affordance so entries stay optional. */
  allowClear?: boolean
}

export function ScaleSlider({
  value,
  onChange,
  min = 1,
  max = 5,
  labels,
  label,
  allowClear = true,
}: SliderProps) {
  const id = useId()
  const steps = max - min + 1
  const active = value ?? null
  const pct = active === null ? 0 : ((active - min) / (max - min)) * 100

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-ink">
          {label}
        </label>
        <div className="flex items-center gap-2">
          <span className="text-[12.5px] text-ink-soft">
            {active === null ? 'Not set' : labels[active - min] ?? ''}
          </span>
          {allowClear && active !== null && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="rounded-full px-1.5 py-0.5 text-[11px] text-ink-muted underline decoration-dotted underline-offset-2 transition hover:text-botanical"
            >
              clear
            </button>
          )}
        </div>
      </div>

      <div className="relative px-0.5">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={1}
          value={active ?? min}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={active === null ? 'Not set' : labels[active - min]}
          className="evora-range peer w-full appearance-none bg-transparent"
          style={{ ['--pct' as string]: `${pct}%` }}
        />
        <div className="pointer-events-none absolute inset-x-0 top-[19px] flex justify-between px-1">
          {Array.from({ length: steps }).map((_, i) => (
            <span
              key={i}
              className={`h-1 w-1 rounded-full transition-colors ${
                active !== null && i <= active - min ? 'bg-cream/80' : 'bg-botanical/25'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="mt-2 flex justify-between text-[10.5px] uppercase tracking-[0.08em] text-ink-muted">
        <span>{labels[0]}</span>
        <span>{labels[labels.length - 1]}</span>
      </div>

      <style>{`
        .evora-range {
          -webkit-appearance: none;
          height: 26px;
        }
        .evora-range::-webkit-slider-runnable-track {
          height: 8px;
          border-radius: 999px;
          background: linear-gradient(to right, #455B49 0%, #8C9C80 var(--pct, 0%), rgba(69,91,73,0.13) var(--pct, 0%), rgba(69,91,73,0.13) 100%);
        }
        .evora-range::-moz-range-track {
          height: 8px;
          border-radius: 999px;
          background: rgba(69,91,73,0.13);
        }
        .evora-range::-moz-range-progress {
          height: 8px;
          border-radius: 999px;
          background: #455B49;
        }
        .evora-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          height: 22px;
          width: 22px;
          margin-top: -7px;
          border-radius: 999px;
          background: #FFFDFB;
          border: 1.5px solid #455B49;
          box-shadow: 0 2px 8px rgba(69,91,73,0.28);
          transition: transform 150ms ease;
        }
        .evora-range:active::-webkit-slider-thumb { transform: scale(1.08); }
        .evora-range::-moz-range-thumb {
          height: 22px;
          width: 22px;
          border-radius: 999px;
          background: #FFFDFB;
          border: 1.5px solid #455B49;
          box-shadow: 0 2px 8px rgba(69,91,73,0.28);
        }
      `}</style>
    </div>
  )
}
