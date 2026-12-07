import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ArrowDownToLine, RefreshCw, X } from 'lucide-react'
import { BottomNav } from './BottomNav'
import { useInstallPrompt } from '@/hooks/useInstallPrompt'
import { onUpdateAvailable } from '@/lib/pwa'

export function AppShell() {
  const location = useLocation()
  const [updateReady, setUpdateReady] = useState(false)
  const [dismissedUpdate, setDismissedUpdate] = useState(false)
  const { canInstall, promptInstall, dismiss } = useInstallPrompt()

  useEffect(() => onUpdateAvailable(setUpdateReady), [])

  // Scroll to top when switching tabs, like a native screen change.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  // Changing the key re-mounts the screen, which restarts its entrance animation
  // and makes tab switches read as real transitions rather than instant swaps.
  const [screenKey, setScreenKey] = useState(location.pathname)
  useEffect(() => {
    setScreenKey(location.pathname)
  }, [location.pathname])

  return (
    <div className="app-shell">
      <main key={screenKey} className="relative flex flex-1 flex-col animate-screen-in">
        <Outlet />
      </main>

      {updateReady && !dismissedUpdate && (
        <div className="fixed inset-x-0 top-0 z-[60] mx-auto w-full max-w-[480px] px-3 pt-[calc(var(--safe-top)+0.5rem)]">
          <div className="flex items-center gap-3 rounded-2xl bg-botanical px-4 py-3 text-cream shadow-lift animate-rise">
            <RefreshCw size={15} className="shrink-0" />
            <p className="flex-1 text-[12px] leading-snug">A newer EVORA is ready.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-cream px-3 py-1.5 text-[11px] font-medium text-botanical"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setDismissedUpdate(true)}
              aria-label="Dismiss"
              className="rounded-full p-1 opacity-60 hover:opacity-100"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {canInstall && (
        <div className="fixed inset-x-0 z-40 mx-auto w-full max-w-[480px] px-3" style={{ bottom: 'calc(var(--tabbar-h) + var(--safe-bottom) + 0.5rem)' }}>
          <div className="flex items-center gap-3 rounded-2xl border border-botanical/10 bg-porcelain/95 px-3.5 py-2.5 shadow-soft backdrop-blur-md animate-rise">
            <ArrowDownToLine size={15} className="shrink-0 text-botanical" />
            <p className="flex-1 text-[11.5px] leading-snug text-ink-soft">
              Add EVORA to your home screen for the full app feel.
            </p>
            <button
              type="button"
              onClick={promptInstall}
              className="rounded-full bg-botanical px-3 py-1.5 text-[11px] font-medium text-cream active:scale-95"
            >
              Install
            </button>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Not now"
              className="rounded-full p-1 text-ink-muted"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  )
}
