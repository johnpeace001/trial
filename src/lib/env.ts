/**
 * Environment access. Public values only — anything secret lives in Netlify
 * Functions (see netlify/functions). Guarded so the app still runs with an
 * empty `.env` in demonstration mode.
 */

function read(key: string): string {
  const value = (import.meta.env as Record<string, string | undefined>)[key]
  return typeof value === 'string' ? value.trim() : ''
}

const SUPABASE_URL = read('VITE_SUPABASE_URL')
const SUPABASE_ANON_KEY = read('VITE_SUPABASE_ANON_KEY')

const looksPlaceholder = (value: string) =>
  !value ||
  value.includes('your-project-ref') ||
  value.includes('your_project') ||
  value.includes('paste') ||
  value.startsWith('sb_publishable_or_anon_key') ||
  value === 'undefined'

export const env = {
  supabaseUrl: SUPABASE_URL,
  supabaseAnonKey: SUPABASE_ANON_KEY,
  vapidPublicKey: read('VITE_VAPID_PUBLIC_KEY'),
  apiBaseUrl: read('VITE_API_BASE_URL').replace(/\/$/, ''),
}

export const isBackendConfigured =
  !looksPlaceholder(SUPABASE_URL) &&
  !looksPlaceholder(SUPABASE_ANON_KEY) &&
  /^https?:\/\//.test(SUPABASE_URL)

export const hasVapidPublicKey = Boolean(
  env.vapidPublicKey && !env.vapidPublicKey.includes('BPublicKeyOnly'),
)

export const APP_VERSION = '1.0.0'
export const APP_BUILD_LABEL = 'Preview build'
