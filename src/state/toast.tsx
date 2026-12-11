import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { Check, Info, X, AlertCircle } from 'lucide-react'
import type { ReactNode } from 'react'

type ToastTone = 'success' | 'info' | 'error'

interface Toast {
  id: number
  message: string
  tone: ToastTone
  leaving?: boolean
}

interface ToastApi {
  push(message: string, tone?: ToastTone): void
}

const ToastContext = createContext<ToastApi>({ push: () => undefined })

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)

  const push = useCallback((message: string, tone: ToastTone = 'success') => {
    const id = ++seq.current
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }])
    window.setTimeout(() => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, 260)
    }, 3200)
  }, [])

  const api = useMemo(() => ({ push }), [push])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-5"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex w-full max-w-[360px] items-start gap-2.5 rounded-2xl px-4 py-3 text-[13px] leading-snug shadow-lift backdrop-blur-md transition-all duration-300 ${
              toast.leaving ? 'translate-y-2 opacity-0' : 'animate-rise'
            } ${
              toast.tone === 'error'
                ? 'bg-terracotta-deep/95 text-porcelain'
                : toast.tone === 'info'
                  ? 'bg-botanical/95 text-cream'
                  : 'bg-botanical/95 text-cream'
            }`}
          >
            <span className="mt-0.5 shrink-0 opacity-90">
              {toast.tone === 'error' ? (
                <AlertCircle size={15} />
              ) : toast.tone === 'info' ? (
                <Info size={15} />
              ) : (
                <Check size={15} />
              )}
            </span>
            <p className="flex-1">{toast.message}</p>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="-mr-1 shrink-0 rounded-full p-0.5 opacity-60 transition hover:opacity-100"
              aria-label="Dismiss"
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
