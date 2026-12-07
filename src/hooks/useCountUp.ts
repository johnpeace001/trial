import { useEffect, useRef, useState } from 'react'

/**
 * Counts a number up when it first appears, so figures feel like they arrive
 * rather than blink into place. Respects prefers-reduced-motion (jumps straight
 * to the value) and restarts whenever `value` changes.
 */
export function useCountUp(value: number | null, duration = 900): number {
  const [display, setDisplay] = useState(value ?? 0)
  const frameRef = useRef(0)
  const fromRef = useRef(0)

  useEffect(() => {
    if (value === null) return

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (reduced) {
      setDisplay(value)
      return
    }

    const from = fromRef.current
    const start = performance.now()
    const delta = value - from
    if (delta === 0) {
      setDisplay(value)
      return
    }

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      // easeOutCubic — quick arrival, gentle settle.
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplay(Math.round(from + delta * eased))
      if (t < 1) frameRef.current = requestAnimationFrame(tick)
      else fromRef.current = value
    }
    frameRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameRef.current)
  }, [value, duration])

  return display
}
