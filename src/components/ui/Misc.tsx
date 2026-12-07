import type { ReactNode } from 'react'
import { Info, ShieldCheck } from 'lucide-react'

/** Small, consistent medical-adjacent disclaimer. */
export function Disclaimer({ children, icon = true }: { children: ReactNode; icon?: boolean }) {
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-sage-mist/60 px-3.5 py-3 text-[11.5px] leading-relaxed text-botanical/85">
      {icon && <Info size={13} className="mt-0.5 shrink-0 opacity-70" />}
      <span>{children}</span>
    </p>
  )
}

export function PrivacyNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink-muted">
      <ShieldCheck size={13} className="mt-0.5 shrink-0 text-sage-deep" />
      <span>{children}</span>
    </p>
  )
}

export function Pill({
  children,
  tone = 'sage',
}: {
  children: ReactNode
  tone?: 'sage' | 'terracotta' | 'sand' | 'green'
}) {
  const tones = {
    sage: 'bg-sage-mist text-botanical',
    terracotta: 'bg-terracotta/12 text-terracotta-deep',
    sand: 'bg-sand-light/45 text-ink-soft',
    green: 'bg-botanical text-cream',
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-[0.08em] ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

export function SectionTitle({
  eyebrow,
  title,
  action,
}: {
  eyebrow?: string
  title: string
  action?: ReactNode
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h2 className="font-display text-[1.28rem] leading-tight text-botanical">{title}</h2>
      </div>
      {action}
    </div>
  )
}

/** Confidence meter for predictions — three soft segments. */
export function ConfidenceMeter({ level }: { level: 'none' | 'low' | 'medium' | 'high' }) {
  const filled = level === 'high' ? 3 : level === 'medium' ? 2 : level === 'low' ? 1 : 0
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`h-1.5 rounded-full transition-colors ${
            i < filled ? 'w-4 bg-sage-deep' : 'w-2.5 bg-botanical/15'
          }`}
        />
      ))}
    </span>
  )
}

export function LoadingDots() {
  return (
    <span className="inline-flex items-center gap-1" aria-label="Loading">
      {[0, 150, 300].map((d) => (
        <span
          key={d}
          className="h-1.5 w-1.5 animate-pulse rounded-full bg-current opacity-60"
          style={{ animationDelay: `${d}ms` }}
        />
      ))}
    </span>
  )
}
