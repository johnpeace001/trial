import { useEffect, useState } from 'react'
import { LogoMark, Wordmark } from '@/components/Brand'

/**
 * The launch veil shown while the session is re-established. Deliberately brief
 * and calm — it must never feel like a loading screen.
 */
export function BootSplash({ message = 'Opening your space' }: { message?: string }) {
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-cream">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-[-10%] h-[420px] w-[420px] rounded-full bg-sage-mist blur-3xl animate-breathe" />
        <div className="absolute -right-28 bottom-[-6%] h-[380px] w-[380px] rounded-full bg-sand-light/60 blur-3xl" />
      </div>
      <div className="relative flex flex-col items-center gap-5 animate-rise">
        <LogoMark size={52} />
        <Wordmark size="lg" />
        <div className="mt-2 flex items-center gap-2">
          <span className="h-1 w-1 animate-pulse rounded-full bg-botanical/40 [animation-delay:0ms]" />
          <span className="h-1 w-1 animate-pulse rounded-full bg-botanical/40 [animation-delay:200ms]" />
          <span className="h-1 w-1 animate-pulse rounded-full bg-botanical/40 [animation-delay:400ms]" />
        </div>
        <p className="eyebrow mt-1">{message}</p>
      </div>
    </div>
  )
}

/** Circular countdown ring used by the personal splash progress. */
export function SilentProgress({ duration, onDone }: { duration: number; onDone?: () => void }) {
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setProgress(p)
      if (p < 1) frame = requestAnimationFrame(tick)
      else onDone?.()
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [duration, onDone])

  const r = 13
  const c = 2 * Math.PI * r
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" className="opacity-70" aria-hidden>
      <circle cx="17" cy="17" r={r} fill="none" stroke="#455B49" strokeOpacity="0.13" strokeWidth="1.5" />
      <circle
        cx="17"
        cy="17"
        r={r}
        fill="none"
        stroke="#455B49"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - progress)}
        transform="rotate(-90 17 17)"
      />
    </svg>
  )
}
