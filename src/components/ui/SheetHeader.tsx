import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'

interface ScreenHeaderProps {
  title?: string
  subtitle?: string
  right?: ReactNode
  back?: boolean | (() => void)
  eyebrow?: string
  large?: boolean
}

/** Native-style screen header used inside app tabs (not the auth flow). */
export function ScreenHeader({
  title,
  subtitle,
  right,
  back = false,
  eyebrow,
  large = true,
}: ScreenHeaderProps) {
  const navigate = useNavigate()
  return (
    <header className="flex items-start justify-between gap-3 pb-5 pt-1">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {back && (
          <button
            type="button"
            onClick={() => (typeof back === 'function' ? back() : navigate(-1))}
            className="-ml-2 mt-0.5 grid h-9 w-9 place-items-center rounded-full text-botanical transition hover:bg-botanical/[0.06] active:scale-95"
            aria-label="Back"
          >
            <ChevronLeft size={22} strokeWidth={1.7} />
          </button>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
          {title && (
            <h1
              className={
                large
                  ? 'font-display text-[1.95rem] leading-[1.15] text-botanical'
                  : 'font-sans text-[17px] font-medium text-ink'
              }
            >
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{subtitle}</p>
          )}
        </div>
      </div>
      {right && <div className="shrink-0 pt-1">{right}</div>}
    </header>
  )
}
