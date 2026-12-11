import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env, isBackendConfigured } from './env'

let client: SupabaseClient | null = null

/**
 * The anon key is public by design; Row Level Security on every personal table
 * is what protects her data. The service-role key never reaches the browser.
 */
export function getSupabase(): SupabaseClient | null {
  if (!isBackendConfigured) return null
  if (!client) {
    try {
      client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'evora.auth.session',
          flowType: 'pkce',
        },
        global: {
          headers: { 'x-application-name': 'evora-pwa' },
        },
      })
    } catch (error) {
      console.warn('[EVORA] Supabase client could not be created.', error)
      return null
    }
  }
  return client
}
