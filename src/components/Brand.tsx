interface LogoProps {
  size?: number
  className?: string
  tone?: 'botanical' | 'cream'
}

/** EVORA mark — a sprig cradled in a circle of light. */
export function LogoMark({ size = 34, className = '', tone = 'botanical' }: LogoProps) {
  const stroke = tone === 'cream' ? '#F8F5EC' : '#455B49'
  const fill = tone === 'cream' ? '#F8F5EC' : '#455B49'
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="24" cy="24" r="22.3" stroke={stroke} strokeOpacity="0.28" strokeWidth="1" />
      <path
        d="M24 38.5c0-8.2 5.7-15.2 13.7-17.2C36.6 30.1 30.7 37 24 38.5Z"
        stroke={stroke}
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M24 38.5c0-8.2-5.7-15.2-13.7-17.2C11.4 30.1 17.3 37 24 38.5Z"
        fill={fill}
        fillOpacity="0.9"
      />
      <path d="M24 39V18.5" stroke={stroke} strokeWidth="1.35" strokeLinecap="round" />
      <circle cx="24" cy="11.5" r="3.6" stroke={stroke} strokeWidth="1.35" />
    </svg>
  )
}

export function Wordmark({
  className = '',
  tone = 'botanical',
  size = 'md',
}: {
  className?: string
  tone?: 'botanical' | 'cream'
  size?: 'sm' | 'md' | 'lg'
}) {
  const scale =
    size === 'lg' ? 'text-[26px] tracking-[0.32em]' : size === 'sm' ? 'text-[14px] tracking-[0.3em]' : 'text-[18px] tracking-[0.34em]'
  return (
    <span
      className={`font-display font-medium uppercase ${scale} ${
        tone === 'cream' ? 'text-cream' : 'text-botanical'
      } ${className}`}
      style={{ paddingLeft: '0.34em' }}
    >
      Evora
    </span>
  )
}

export function LogoLockup({
  tone = 'botanical',
  size = 'md',
  className = '',
  showTagline = false,
}: {
  tone?: 'botanical' | 'cream'
  size?: 'sm' | 'md' | 'lg'
  className?: string
  showTagline?: boolean
}) {
  const markSize = size === 'lg' ? 46 : size === 'sm' ? 26 : 34
  return (
    <div className={`flex flex-col items-center gap-3 ${className}`}>
      <div className="flex items-center gap-2.5">
        <LogoMark size={markSize} tone={tone} />
        <Wordmark tone={tone} size={size} />
      </div>
      {showTagline && (
        <p
          className={`font-display text-[15px] italic ${
            tone === 'cream' ? 'text-cream/80' : 'text-ink-soft'
          }`}
        >
          Feel your rhythm. Understand your body.
        </p>
      )}
    </div>
  )
}
