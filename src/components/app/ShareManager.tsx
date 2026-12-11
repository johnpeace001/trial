import { useEffect, useState } from 'react'
import { Copy, Eye, Link2, Loader2, Lock, Plus, Share2, Trash2 } from 'lucide-react'
import type { ShareLink, SharePermissions } from '@shared/share'
import {
  DEFAULT_SHARE_PERMISSIONS,
  EXPIRY_CHOICES,
  SHARE_OPTIONS,
  SHARE_PATH_PREFIX,
  daysRemaining,
  enabledCount,
  shareState,
} from '@shared/share'
import { Sheet } from '@/components/ui/Sheet'
import { SelectChip } from '@/components/ui/Chip'
import { TextField } from '@/components/ui/Field'
import { Toggle } from '@/components/ui/Toggle'
import { useApp } from '@/state/AppContext'
import { useToast } from '@/state/toast'

/**
 * Manage read-only companion links.
 *
 * Copy is deliberate: this is a health record, so the screen says plainly what
 * is shared, what never is, and how to withdraw it. There is no "share
 * everything" shortcut by design.
 */
export function ShareManager({ open, onClose }: { open: boolean; onClose(): void }) {
  const { backend, user } = useApp()
  const toast = useToast()
  const [links, setLinks] = useState<ShareLink[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const [label, setLabel] = useState('')
  const [permissions, setPermissions] = useState<SharePermissions>(DEFAULT_SHARE_PERMISSIONS)
  const [expiry, setExpiry] = useState('30d')

  const load = async () => {
    if (!user) return
    setLoading(true)
    try {
      setLinks(await backend.listShareLinks(user.id))
    } catch {
      toast.push('Could not load your shared links', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open && user) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id])

  useEffect(() => {
    if (!open) {
      setCreating(false)
      setLabel('')
      setPermissions(DEFAULT_SHARE_PERMISSIONS)
      setExpiry('30d')
      setConfirmDelete(null)
    }
  }, [open])

  const create = async () => {
    if (!user) return
    setBusyId('new')
    try {
      const choice = EXPIRY_CHOICES.find((c) => c.key === expiry)
      const expiresAt = choice?.days
        ? new Date(Date.now() + choice.days * 86_400_000).toISOString()
        : null
      const link = await backend.createShareLink(user.id, {
        recipient_label: label.trim() || 'Companion',
        permissions,
        expires_at: expiresAt,
      })
      setLinks((prev) => [link, ...prev])
      setCreating(false)
      setLabel('')
      setPermissions(DEFAULT_SHARE_PERMISSIONS)
      toast.push('Companion link created')
      void copyLink(link)
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not create the link', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const shareUrl = (link: ShareLink) =>
    `${window.location.origin}${SHARE_PATH_PREFIX}/${link.token}`

  const copyLink = async (link: ShareLink) => {
    try {
      await navigator.clipboard.writeText(shareUrl(link))
      toast.push('Link copied — send it to them directly', 'info')
    } catch {
      toast.push(shareUrl(link), 'info')
    }
  }

  const revoke = async (link: ShareLink) => {
    if (!user) return
    setBusyId(link.id)
    try {
      await backend.revokeShareLink(user.id, link.id)
      setLinks((prev) =>
        prev.map((l) => (l.id === link.id ? { ...l, revoked_at: new Date().toISOString() } : l)),
      )
      toast.push('Access withdrawn')
    } catch {
      toast.push('Could not withdraw access', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (link: ShareLink) => {
    if (!user) return
    setBusyId(link.id)
    try {
      await backend.deleteShareLink(user.id, link.id)
      setLinks((prev) => prev.filter((l) => l.id !== link.id))
      setConfirmDelete(null)
      toast.push('Link deleted', 'info')
    } catch {
      toast.push('Could not delete the link', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const chosen = enabledCount(permissions)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Share with someone"
      description="A read-only window. Never an account, never editable."
    >
      <div className="space-y-4 pb-4">
        <div className="rounded-2xl bg-sage-mist/50 p-3.5">
          <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-botanical">
            <Lock size={12} /> What is never shared
          </p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-soft">
            Your notes, weight, symptoms' severity, journal entries and account details stay
            private no matter what you choose below. They can see a summary — nothing more.
          </p>
        </div>

        {!creating && (
          <>
            {loading ? (
              <div className="space-y-2">
                {[0, 1].map((i) => (
                  <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-botanical/[0.05]" />
                ))}
              </div>
            ) : links.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-botanical/15 px-4 py-7 text-center">
                <Link2 size={18} className="mx-auto text-botanical/40" />
                <p className="mt-2 text-[12px] text-ink-soft">No shared links yet.</p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  Create one when someone needs to know where you are in your cycle.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {links.map((link) => {
                  const state = shareState(link)
                  const left = daysRemaining(link)
                  return (
                    <li
                      key={link.id}
                      className="rounded-2xl border border-botanical/[0.08] bg-porcelain p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium text-ink">
                            {link.recipient_label}
                          </p>
                          <p className="mt-0.5 text-[10.5px] text-ink-muted">
                            {state === 'active'
                              ? left == null
                                ? 'Active until you revoke it'
                                : `Active · ${left} ${left === 1 ? 'day' : 'days'} left`
                              : state === 'expired'
                                ? 'Expired'
                                : 'Access withdrawn'}
                            {' · '}
                            {enabledCount(link.permissions)} of {SHARE_OPTIONS.length} details
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] uppercase tracking-[0.1em] ${
                            state === 'active'
                              ? 'bg-sage-mist text-botanical'
                              : 'bg-botanical/[0.06] text-ink-muted'
                          }`}
                        >
                          {state}
                        </span>
                      </div>

                      {state === 'active' && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => copyLink(link)}
                            aria-label={`Copy link for ${link.recipient_label}`}
                            className="flex items-center gap-1 rounded-full bg-botanical/[0.07] px-2.5 py-1.5 text-[11px] text-botanical transition active:scale-95"
                          >
                            <Copy size={11} /> Copy link
                          </button>
                          <a
                            href={`${SHARE_PATH_PREFIX}/${link.token}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1 rounded-full bg-botanical/[0.07] px-2.5 py-1.5 text-[11px] text-botanical transition active:scale-95"
                          >
                            <Eye size={11} /> Preview
                          </a>
                          <button
                            type="button"
                            onClick={() => revoke(link)}
                            disabled={busyId === link.id}
                            aria-label={`Withdraw access for ${link.recipient_label}`}
                            className="flex items-center gap-1 rounded-full bg-terracotta/[0.09] px-2.5 py-1.5 text-[11px] text-terracotta-deep transition active:scale-95 disabled:opacity-50"
                          >
                            <Lock size={11} /> Withdraw
                          </button>
                        </div>
                      )}

                      {state !== 'active' && (
                        <div className="mt-2.5">
                          {confirmDelete === link.id ? (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => remove(link)}
                                disabled={busyId === link.id}
                                className="rounded-full bg-terracotta px-3 py-1.5 text-[11px] text-cream disabled:opacity-50"
                              >
                                Delete permanently
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(null)}
                                className="rounded-full bg-botanical/[0.07] px-3 py-1.5 text-[11px] text-ink-soft"
                              >
                                Keep
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(link.id)}
                              aria-label={`Delete link for ${link.recipient_label}`}
                              className="flex items-center gap-1 rounded-full bg-botanical/[0.07] px-2.5 py-1.5 text-[11px] text-ink-muted transition active:scale-95"
                            >
                              <Trash2 size={11} /> Delete
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}

            <button
              type="button"
              onClick={() => setCreating(true)}
              className="btn-primary flex w-full items-center justify-center gap-1.5"
            >
              <Plus size={14} /> New companion link
            </button>
          </>
        )}

        {creating && (
          <div className="space-y-4">
            <TextField
              label="Who is this for?"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Yemi"
              maxLength={40}
              hint="Just a label for you — they never see it as a name request."
            />

            <div>
              <p className="field-label">What they can see</p>
              <div className="divide-y divide-botanical/[0.06] overflow-hidden rounded-2xl border border-botanical/[0.08] bg-porcelain">
                {SHARE_OPTIONS.map((option) => (
                  <div key={option.key} className="flex items-center gap-3 px-3.5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] text-ink">{option.label}</p>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-ink-muted">
                        {option.description}
                      </p>
                    </div>
                    <Toggle
                      checked={permissions[option.key]}
                      onChange={(next) =>
                        setPermissions((p) => ({ ...p, [option.key]: next, notes: false }))
                      }
                      label={option.label}
                    />
                  </div>
                ))}
              </div>
              {chosen === 0 && (
                <p className="mt-2 text-[11px] text-terracotta-deep">
                  Nothing is selected — they would see an empty page.
                </p>
              )}
            </div>

            <div>
              <p className="field-label">Stops working after</p>
              <div className="flex flex-wrap gap-1.5">
                {EXPIRY_CHOICES.map((choice) => (
                  <SelectChip
                    key={choice.key}
                    selected={expiry === choice.key}
                    compact
                    onClick={() => setExpiry(choice.key)}
                  >
                    {choice.label}
                  </SelectChip>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={create}
                disabled={busyId === 'new' || chosen === 0}
                className="btn-primary flex flex-1 items-center justify-center gap-1.5"
              >
                {busyId === 'new' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <>
                    <Share2 size={13} /> Create link
                  </>
                )}
              </button>
              <button type="button" onClick={() => setCreating(false)} className="btn-ghost px-4">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  )
}
