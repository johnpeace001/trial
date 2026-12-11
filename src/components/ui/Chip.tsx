import type { ReactNode } from 'react'

interface SelectChipProps {
  selected: boolean
  onClick(): void
  children: ReactNode
  icon?: ReactNode
  compact?: boolean
  tone?: 'sage' | 'terracotta'
}

export function SelectChip({ selected, onClick, children, icon, compact, tone = 'sage' }: SelectChipProps) {
  const activeTone =
    tone === 'terracotta'
      ? 'border-terracotta bg-terracotta text-porcelain'
      : 'border-botanical bg-botanical text-cream'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`inline-flex items-center gap-1.5 rounded-full border transition-all duration-200 ease-gentle active:scale-[0.96] ${
        compact ? 'px-3 py-1.5 text-[12px]' : 'px-3.5 py-2 text-[12.5px]'
      } font-medium ${
        selected
          ? `${activeTone} shadow-[0_4px_12px_-6px_rgba(69,91,73,0.6)]`
          : 'border-botanical/12 bg-porcelain text-ink-soft hover:border-botanical/25'
      }`}
    >
      {icon && <span className={selected ? 'opacity-95' : 'opacity-70'}>{icon}</span>}
      {children}
    </button>
  )
}

export function StatPill({ label, value, tone = 'sage' }: { label: string; value: ReactNode; tone?: 'sage' | 'sand' | 'terracotta' }) {
  const tones = {
    sage: 'bg-sage-mist text-botanical',
    sand: 'bg-sand-light/50 text-ink',
    terracotta: 'bg-terracotta/12 text-terracotta-deep',
  }
  return (
    <div className={`rounded-2xl px-3 py-2.5 ${tones[tone]}`}>
      <p className="text-[10px] font-medium uppercase tracking-[0.12em] opacity-60">{label}</p>
      <p className="mt-0.5 font-display text-[1.15rem] leading-none">{value}</p>
    </div>
  )
}
