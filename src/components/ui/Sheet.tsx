import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  dismissable?: boolean
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  dismissable = true,
}: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  /**
   * `open` is a command, but unmounting the instant it flips to false would
   * snap the panel away. We keep it mounted for the exit animation instead.
   */
  const [visible, setVisible] = useState(open)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (open) {
      setVisible(true)
      setClosing(false)
      return
    }
    if (!visible) return
    setClosing(true)
    const t = window.setTimeout(() => {
      setVisible(false)
      setClosing(false)
    }, 280)
    return () => window.clearTimeout(t)
  }, [open, visible])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissable) onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose, dismissable])

  if (!visible) return null

  return (
    <div
      className={`sheet-backdrop ${closing ? 'animate-fade-out' : 'animate-fade-backdrop'}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && dismissable) onClose()
      }}
      role="presentation"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title ?? 'Panel'}
        className={`sheet-panel focus:outline-none ${
          closing ? 'animate-sheet-down' : 'animate-sheet-up'
        }`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 bg-cream/95 px-5 pb-3 pt-3 backdrop-blur-md">
          <div className="mx-auto h-1.5 w-11 rounded-full bg-botanical/15" aria-hidden />
          {dismissable && (
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-2 rounded-full p-2 text-ink-muted transition hover:bg-botanical/[0.06] hover:text-botanical"
              aria-label="Close"
            >
              <X size={17} />
            </button>
          )}
        </div>
        <div className="px-5">
          {title && (
            <header className="pb-4">
              <h2 className="display-lg text-[1.55rem]">{title}</h2>
              {description && (
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">{description}</p>
              )}
            </header>
          )}
          {children}
        </div>
        {footer && (
          <div className="sticky bottom-0 mt-4 border-t border-botanical/[0.07] bg-cream/95 px-5 pb-2 pt-3 backdrop-blur-md">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

interface ConfirmProps {
  open: boolean
  title: string
  body?: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'default' | 'danger'
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'default',
  onConfirm,
  onClose,
}: ConfirmProps) {
  return (
    <Sheet open={open} onClose={onClose} dismissable>
      <div className="pb-2 pt-1">
        <h2 className="display-lg text-[1.5rem]">{title}</h2>
        {body && <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{body}</p>}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              onConfirm()
              onClose()
            }}
            className={tone === 'danger' ? 'btn-terracotta w-full' : 'btn-primary w-full'}
          >
            {confirmLabel}
          </button>
          <button type="button" onClick={onClose} className="btn-ghost w-full">
            {cancelLabel}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
