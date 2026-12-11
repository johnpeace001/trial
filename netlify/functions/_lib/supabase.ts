/**
 * Server-only Supabase client using the service-role key.
 * This module must never be imported by anything under `src/`.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let cached: SupabaseClient | null = null

export function serviceClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !key) {
    throw new Error(
      'Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY. See .env.example for the full list.',
    )
  }
  if (!cached) {
    cached = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { 'x-application-name': 'evora-reminders' } },
    })
  }
  return cached
}

export function isConfigured(): boolean {
  return Boolean(
    (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) &&
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  )
}

/** Resolve the caller from a Supabase access token. */
export async function requireUser(authorization: string | null) {
  if (!authorization?.startsWith('Bearer ')) {
    return { user: null, error: 'Missing bearer token' as const }
  }
  const token = authorization.slice(7)
  const client = serviceClient()
  const { data, error } = await client.auth.getUser(token)
  if (error || !data.user) return { user: null, error: 'Invalid or expired session' as const }
  return { user: data.user, error: null }
}
