import { useEffect, useMemo, useState } from 'react'
import type { CyclePrediction } from '@shared/types'

interface CycleRingProps {
  prediction: CyclePrediction
  size?: number
  stroke?: number
  children?: React.ReactNode
}

/**
 * A single continuous arc representing the current cycle. Actual menstruation
 * is solid botanical; the estimated fertile window and ovulation are dashed and
 * lighter — predictions never look as concrete as records.
 */
export function CycleRing({ prediction, size = 232, stroke = 10, children }: CycleRingProps) {
  const {
    currentCycleDay,
    effectiveCycleLength,
    periodLength,
    ovulationDate,
    lastPeriodStart,
    currentPhase,
  } = prediction

  const length = Math.max(effectiveCycleLength ?? 28, 21)
  const radius = (size - stroke * 2 - 8) / 2
  const cx = size / 2
  const cy = size / 2
  const circumference = 2 * Math.PI * radius

  const progress = useMemo(() => {
    if (!currentCycleDay || currentCycleDay < 1) return 0
    return Math.min(1, currentCycleDay / length)
  }, [currentCycleDay, length])

  /**
   * Draw the arc on entry instead of presenting it fully formed — the sweep
   * makes the cycle's length legible at a glance.
   */
  const [drawn, setDrawn] = useState(0)
  useEffect(() => {
    const t = window.setTimeout(() => setDrawn(progress), 120)
    return () => window.clearTimeout(t)
  }, [progress])

  const periodFraction = Math.min(1, periodLength / length)
  const ovulationIndex = ovulationDate && lastPeriodStart ? length - 14 : Math.round(length * 0.5)

  const phaseTone: Record<string, string> = {
    menstrual: '#C48E7B',
    follicular: '#A7B49B',
    ovulation: '#8C9C80',
    luteal: '#CBBDA8',
    unknown: '#A7B49B',
  }

  const angle = drawn * 360 - 90

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} role="img" aria-label="Cycle progress">
        <defs>
          <linearGradient id="ringTrail" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#455B49" />
            <stop offset="1" stopColor="#8C9C80" />
          </linearGradient>
          <filter id="ringGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Track */}
        <circle cx={cx} cy={cy} r={radius} fill="none" stroke="rgba(69,91,73,0.08)" strokeWidth={stroke} />

        {/* Estimated period segment — dashed, sand */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#CBBDA8"
          strokeOpacity="0.75"
          strokeWidth={stroke}
          strokeDasharray={`${circumference * periodFraction * 0.42} ${circumference}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cy})`}
        />

        {/* Estimated ovulation marker */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#8C9C80"
          strokeOpacity="0.55"
          strokeWidth={stroke + 1}
          strokeDasharray={`1.5 ${circumference}`}
          transform={`rotate(${(ovulationIndex / length) * 360 - 90} ${cx} ${cy})`}
        />

        {/* Progress arc */}
        {currentCycleDay ? (
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="url(#ringTrail)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - drawn)}
            transform={`rotate(-90 ${cx} ${cy})`}
            filter="url(#ringGlow)"
            style={{ transition: 'stroke-dashoffset 1500ms cubic-bezier(0.16,1,0.3,1)' }}
          />
        ) : null}

        {/* Today marker dot */}
        {currentCycleDay ? (
          <g transform={`rotate(${angle} ${cx} ${cy})`}>
            <circle cx={cx} cy={cy - radius} r={stroke / 2 + 2.5} fill="#FFFDFB" />
            <circle
              cx={cx}
              cy={cy - radius}
              r={stroke / 2 - 0.5}
              fill={phaseTone[currentPhase] ?? '#455B49'}
            />
          </g>
        ) : null}
      </svg>

      <div className="absolute inset-0 grid place-items-center">
        <div className="flex animate-scale-in flex-col items-center text-center [animation-delay:260ms]">
          {children}
        </div>
      </div>
    </div>
  )
}
