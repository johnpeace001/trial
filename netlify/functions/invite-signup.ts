/**
 * Server-side invite gate.
 *
 * POST /api/invite-signup  { email, password, preferredName, inviteCode }
 *
 * Supabase's own sign-up endpoint is public, so a client-side code check can
 * always be bypassed by calling it directly. This function is the enforcement
 * point: it validates the code before creating anything, and it is the step the
 * app uses whenever a server is available.
 *
 * Required environment: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, EVORA_INVITE_CODE.
 */
import type { Handler, HandlerEvent } from '@netlify/functions'
import { corsHeaders, fail } from './_lib/http'
import { isConfigured, serviceClient } from './_lib/supabase'

const MIN_CODE_LENGTH = 8

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export const handler: Handler = async (event: HandlerEvent) => {
  const headers = corsHeaders(event.headers.origin ?? null)
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' }
  if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed')

  if (!isConfigured()) {
    return fail(503, 'Sign-up is not configured on this deployment.')
  }

  const expected = (process.env.EVORA_INVITE_CODE ?? '').trim()
  if (expected.length < MIN_CODE_LENGTH) {
    // Refuse rather than allow: an unset code must never open registration.
    return fail(503, 'Sign-ups are closed: no invite code is configured.')
  }

  let payload: { email?: string; password?: string; preferredName?: string; inviteCode?: string }
  try {
    payload = JSON.parse(event.body ?? '{}')
  } catch {
    return fail(400, 'Invalid request body.')
  }

  const email = (payload.email ?? '').trim().toLowerCase()
  const password = payload.password ?? ''
  const preferredName = (payload.preferredName ?? '').trim().slice(0, 40) || 'Friend'
  const inviteCode = (payload.inviteCode ?? '').trim()

  if (!safeEqual(inviteCode, expected)) {
    // One message, no detail: never confirm how close a guess was.
    return fail(403, 'That invite code is not valid.')
  }
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return fail(400, 'That email is not valid.')
  if (password.length < 8) return fail(400, 'Use a password of at least 8 characters.')

  const client = serviceClient()

  // createUser bypasses the public sign-up path entirely, so no uninvited
  // account can be made by calling Supabase directly.
  const { data, error } = await client.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { preferred_name: preferredName },
  })

  if (error) {
    const exists = /already|registered|exists/i.test(error.message)
    return fail(exists ? 409 : 400, exists ? 'An account already exists with this email.' : error.message)
  }

  return {
    statusCode: 201,
    headers,
    body: JSON.stringify({ ok: true, userId: data.user?.id ?? null, needsEmailConfirmation: false }),
  }
}
