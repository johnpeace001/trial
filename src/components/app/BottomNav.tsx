import { NavLink } from 'react-router-dom'
import { Activity, BookHeart, Home, LineChart, User } from 'lucide-react'

const TABS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/cycle', label: 'Cycle', icon: Activity, end: false },
  { to: '/journal', label: 'Journal', icon: BookHeart, end: false },
  { to: '/insights', label: 'Insights', icon: LineChart, end: false },
  { to: '/profile', label: 'Profile', icon: User, end: false },
]

export function BottomNav() {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-cream via-cream/95 to-transparent" />
      <div className="relative px-3 pb-2">
        <div className="flex items-end justify-between gap-0.5 rounded-[1.6rem] border border-botanical/[0.08] bg-porcelain/92 px-1.5 py-1.5 shadow-[0_-2px_24px_-12px_rgba(69,91,73,0.25)] backdrop-blur-xl">
          {TABS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `group relative flex flex-1 flex-col items-center gap-1 rounded-[1.25rem] py-2 transition-colors duration-300 ${
                  isActive ? 'text-botanical' : 'text-ink-muted hover:text-ink-soft'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`absolute inset-x-1.5 inset-y-0 rounded-[1.15rem] transition-all duration-300 ease-gentle ${
                      isActive ? 'bg-sage-mist/85 opacity-100' : 'opacity-0'
                    }`}
                    aria-hidden
                  />
                  <span className="relative transition-transform duration-300 ease-gentle group-active:scale-90">
                    <Icon
                      size={19}
                      strokeWidth={isActive ? 2 : 1.6}
                      className={isActive ? 'text-botanical' : ''}
                    />
                  </span>
                  <span
                    className={`relative text-[9.5px] tracking-[0.02em] transition-all ${
                      isActive ? 'font-semibold text-botanical' : 'font-medium'
                    }`}
                  >
                    {label}
                  </span>
                  {isActive && (
                    <span className="absolute -top-px left-1/2 h-[3px] w-5 -translate-x-1/2 rounded-full bg-botanical/70" aria-hidden />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  )
}
