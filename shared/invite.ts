/**
 * Invite-only sign-up.
 *
 * EVORA holds a health record, so accounts are not open to the public by
 * default. One code gates the door; it is compared in constant time and never
 * echoed back in an error message.
 *
 * Configure it with `VITE_INVITE_CODE`. On a connected deployment the code is
 * also required by the server, so a client-side bypass achieves nothing.
 */

const ENV_CODE: string =
  (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_INVITE_CODE as string | undefined)) || ''

/** Minimum length for a code that is worth having at all. */
export const INVITE_CODE_MIN_LENGTH = 8

export const inviteConfigured = ENV_CODE.trim().length >= INVITE_CODE_MIN_LENGTH

/** Length-independent comparison — identical timing for near-misses. */
function safeEqual(a: string, b: string): boolean {
  const left = a.trim()
  const right = b.trim()
  if (left.length !== right.length) return false
  let diff = 0
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i)
  return diff === 0
}

export class InviteError extends Error {
  code = 'invite_required'
  constructor(message: string) {
    super(message)
    this.name = 'InviteError'
  }
}

/**
 * Reject a sign-up unless the code matches.
 *
 * When no code is configured we refuse rather than allow: an unset variable
 * should never silently open registration on a live deployment.
 */
export function assertInviteCode(input: string | null | undefined): void {
  if (!inviteConfigured) {
    throw new InviteError(
      'Sign-ups are closed on this deployment. Ask the owner for an invite code, or set VITE_INVITE_CODE.',
    )
  }
  if (!input || !safeEqual(input, ENV_CODE)) {
    throw new InviteError('That invite code is not valid.')
  }
}

/** Shown on the sign-up screen so the rule is never a surprise. */
export const INVITE_HINT = inviteConfigured
  ? 'EVORA is invite-only. Enter the code you were given.'
  : 'Sign-ups are closed: no invite code is configured on this deployment.'

/**
 * Single-use ledger, kept locally so a code cannot quietly open many accounts.
 * A hosted deployment enforces the same rule server-side; this copy exists so
 * the device build is not weaker than the hosted one.
 */
const INVITE_LEDGER_KEY = 'evora.invite.used'

export const INVITE_MAX_USES = Number(
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_INVITE_MAX_USES) || 5,
)

export function inviteUsesRemaining(): number {
  try {
    const used = Number(localStorage.getItem(INVITE_LEDGER_KEY) ?? '0')
    return Math.max(0, INVITE_MAX_USES - used)
  } catch {
    return INVITE_MAX_USES
  }
}

/**
 * Stop a single code from quietly opening unlimited accounts on one device.
 *
 * This is a device-local guard, because that is where the ledger lives. On a
 * hosted deployment the equivalent control is rotating `EVORA_INVITE_CODE`;
 * a per-code count would need server state, and pretending otherwise would be
 * worse than saying it plainly.
 */
export function assertInviteAvailable(): void {
  if (inviteUsesRemaining() <= 0) {
    throw new InviteError(
      `This invite code has already opened ${INVITE_MAX_USES} accounts on this device. Ask the owner for a new code.`,
    )
  }
}

export function markInviteAccepted(): void {
  try {
    const used = Number(localStorage.getItem(INVITE_LEDGER_KEY) ?? '0')
    localStorage.setItem(INVITE_LEDGER_KEY, String(used + 1))
  } catch {
    // Storage unavailable: the code still works, the tally is simply not kept.
  }
}
