import { useEffect, useMemo, useRef, useState } from 'react'
import { LogoMark } from '@/components/Brand'
import { readCachedLaunchPhoto } from '@/lib/idb'
import { useApp } from '@/state/AppContext'
import { greeting } from '@/lib/greeting'

const SPLASH_MS = 2100
const DEMO_PORTRAIT = '/icons/splash-portrait-lg.jpg'
/** Fictional placeholder bundled with the demo build only. */
const DEMO_AVATAR = '/icons/demo-avatar.jpg'

interface SplashProps {
  onDone(): void
  /** When true (session restoring), the splash waits for auth to resolve. */
  holdUntilReady?: boolean
}

/**
 * SCREEN A — the personal splash.
 *
 * A portrait-forward, full-bleed opening moment. The photograph is either the
 * privately cached launch portrait (IndexedDB — never a public URL) or the
 * bundled fictional placeholder. Fades into auth or the dashboard.
 */
export function Splash({ onDone, holdUntilReady = false }: SplashProps) {
  const { status, user, profile, avatarUrl, backendKind } = useApp()
  const [localPhoto, setLocalPhoto] = useState<string | null>(null)
  const [photoLoaded, setPhotoLoaded] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const revokedRef = useRef<string | null>(null)

  const cachedOwner = user?.id ?? null

  useEffect(() => {
    let cancelled = false
    if (!cachedOwner) return
    void readCachedLaunchPhoto(cachedOwner).then((cached) => {
      if (cancelled || !cached) return
      revokedRef.current = cached.url
      setLocalPhoto(cached.url)
    })
    return () => {
      cancelled = true
      if (revokedRef.current) {
        URL.revokeObjectURL(revokedRef.current)
        revokedRef.current = null
      }
    }
  }, [cachedOwner])

  // The demo account ships with a fictional placeholder portrait; a real
  // account only ever shows her privately-cached or signed photograph.
  const portrait = localPhoto ?? avatarUrl ?? (backendKind === 'demo' ? DEMO_AVATAR : null)
  const name = profile?.preferred_name?.trim() || null

  // Independent, calm progress pips for the 2-second hold.
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / SPLASH_MS)
      setProgress(p)
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  // Auth restoring may take longer than the splash beat; never cut it short,
  // and never leave before we know where to go.
  // Session restore normally resolves in well under a second. If it hangs, move
  // on gracefully after a short grace period instead of stranding her here.
  const [restoreTimedOut, setRestoreTimedOut] = useState(false)
  useEffect(() => {
    if (status !== 'booting') return
    const t = window.setTimeout(() => setRestoreTimedOut(true), 3200)
    return () => window.clearTimeout(t)
  }, [status])

  const settled = status !== 'booting' || restoreTimedOut
  const holdSatisfied = !holdUntilReady || settled
  const ready = progress >= 1

  useEffect(() => {
    if (!ready) return
    if (holdSatisfied) {
      const t = window.setTimeout(() => {
        setLeaving(true)
        window.setTimeout(onDone, 520)
      }, 120)
      return () => window.clearTimeout(t)
    }
  }, [ready, holdSatisfied, onDone])

  const message = useMemo(() => greeting(new Date()), [])

  return (
    <div
      className={`relative flex min-h-[100dvh] w-full flex-col overflow-hidden bg-cream transition-opacity duration-500 ease-gentle ${
        leaving ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Ambient botanical wash */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 top-[-12%] h-[520px] w-[520px] rounded-full bg-sage-mist blur-[70px] animate-breathe" />
        <div className="absolute -right-32 bottom-[-16%] h-[460px] w-[460px] rounded-full bg-sand-light/70 blur-[70px]" />
      </div>

      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-[480px] flex-col px-5 pb-8 pt-[calc(var(--safe-top)+2.25rem)]">
        {/* Brand line */}
        <div className="flex flex-col items-center gap-3 animate-bloom">
          <LogoMark size={38} />
          <span
            className="font-display text-[13px] font-medium uppercase tracking-[0.52em] text-botanical/85"
            style={{ paddingLeft: '0.52em' }}
          >
            Evora
          </span>
        </div>

        {/* Portrait */}
        <div className="relative mt-8 flex flex-1 items-center justify-center">
          <div className="relative w-full">
            <div
              className="pointer-events-none absolute inset-x-6 -bottom-2 h-28 rounded-[60%] bg-botanical/10 blur-2xl"
              aria-hidden
            />
            <div className="relative mx-auto aspect-[4/5] w-[86%] animate-rise-slow overflow-hidden rounded-[2.25rem] bg-sage-mist shadow-[0_30px_60px_-30px_rgba(69,91,73,0.45)] ring-1 ring-white/60 [animation-delay:120ms]">
              <img
                src={portrait ?? DEMO_PORTRAIT}
                srcSet={
                  portrait
                    ? undefined
                    : '/icons/splash-portrait-sm.jpg 480w, /icons/splash-portrait-lg.jpg 720w'
                }
                sizes="(max-width: 480px) 80vw, 380px"
                alt=""
                onLoad={() => setPhotoLoaded(true)}
                onError={() => setPhotoLoaded(true)}
                className={`h-full w-full object-cover transition-[opacity,transform] duration-[2200ms] ease-gentle ${
                  photoLoaded ? 'scale-100 opacity-100' : 'scale-[1.08] opacity-0'
                }`}
                draggable={false}
              />
              {/* Soft vignette keeps the placeholder calm and premium */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-botanical/35 via-transparent to-white/10" />
              <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/20" />
              <div className="absolute inset-x-0 bottom-0 p-5">
                <p className="font-display text-[13px] italic text-cream/90 drop-shadow-sm">
                  a space that is entirely yours
                </p>
              </div>
            </div>

            {/* Floating botanical sprig accent */}
            <svg
              className="absolute -right-1 top-4 h-24 w-16 text-sage-deep/70 animate-drift"
              viewBox="0 0 60 100"
              fill="none"
              aria-hidden
            >
              <path d="M8 98C22 70 30 44 26 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              {[0, 1, 2, 3].map((i) => (
                <ellipse
                  key={i}
                  cx={12 + i * 3}
                  cy={30 + i * 15}
                  rx="9"
                  ry="4.5"
                  fill="currentColor"
                  opacity={0.35 - i * 0.05}
                  transform={`rotate(${-32 + i * 8} ${12 + i * 3} ${30 + i * 15})`}
                />
              ))}
            </svg>
          </div>
        </div>

        {/* Greeting */}
        <div className="mt-9 animate-rise-slow [animation-delay:320ms]">
          <p className="eyebrow mb-2 text-center">{message}</p>
          <h1 className="text-balance text-center font-display text-[2.05rem] leading-[1.12] text-botanical">
            {name ? <>Welcome back, {name}.</> : <>Welcome to Evora.</>}
          </h1>
          <p className="mx-auto mt-3 max-w-[19rem] text-balance text-center text-[13px] leading-relaxed text-ink-soft">
            Feel your rhythm. Understand your body.
          </p>
        </div>

        {/* Entrance affordance */}
        <div className="mt-8 flex flex-col items-center gap-3">
          <div className="relative h-[3px] w-24 overflow-hidden rounded-full bg-botanical/12">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-botanical/55 transition-[width] duration-200 ease-linear"
              style={{ width: `${Math.max(progress * 100, 4)}%` }}
            />
          </div>
          <p className="text-[10px] uppercase tracking-[0.22em] text-ink-muted">
            {holdSatisfied ? 'Entering' : 'Restoring your session'}
          </p>
        </div>
      </div>
    </div>
  )
}
