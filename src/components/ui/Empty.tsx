import type { ReactNode } from 'react'

/** Quiet empty state — a leaf, a line of prose, an optional action. */
export function Empty({
  title,
  body,
  action,
  glyph = 'leaf',
}: {
  title: string
  body?: string
  action?: ReactNode
  glyph?: 'leaf' | 'moon' | 'pen'
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden className="mb-4 opacity-70">
        {glyph === 'moon' ? (
          <path
            d="M30 8a16 16 0 100 32 13 13 0 010-32Z"
            stroke="#A7B49B"
            strokeWidth="1.3"
            fill="#A7B49B"
            fillOpacity="0.16"
          />
        ) : glyph === 'pen' ? (
          <>
            <path d="M12 34l4-10L30 10l6 6-14 14-10 4Z" stroke="#A7B49B" strokeWidth="1.3" fill="#A7B49B" fillOpacity="0.14" />
            <path d="M28 12l6 6" stroke="#A7B49B" strokeWidth="1.3" />
          </>
        ) : (
          <>
            <path d="M24 40c0-9.7 6.8-18 16.3-20.4C38.9 32.1 32 40.2 24 40Z" stroke="#A7B49B" strokeWidth="1.3" />
            <path d="M24 40c0-9.7-6.8-18-16.3-20.4C9.1 32.1 16 40.2 24 40Z" fill="#A7B49B" fillOpacity="0.18" />
            <path d="M24 40V14" stroke="#A7B49B" strokeWidth="1.3" strokeLinecap="round" />
          </>
        )}
      </svg>
      <p className="font-display text-[1.3rem] leading-snug text-botanical">{title}</p>
      {body && <p className="mt-1.5 max-w-[17rem] text-[13px] leading-relaxed text-ink-soft">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
