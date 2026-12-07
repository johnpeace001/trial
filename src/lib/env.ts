/**
 * Environment access. Public values only — anything secret lives in Netlify
 * Functions (see netlify/functions). Guarded so the app still runs with an
 * empty `.env`, the app runs on the device backend instead.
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

export const APP_VERSION = '1.1.0'

/**
 * Build identification.
 *
 * Deploying a PWA makes "is this the new one?" a genuinely hard question: the
 * service worker may serve a cached shell, and there is no way to compare
 * timestamps by eye. So every build carries a stamp, and Profile shows it.
 *
 * `VITE_BUILD_STAMP` is set at build time; when it is absent (a bare
 * `npm run dev`) we fall back to the build date so the value is never blank.
 */
export const APP_BUILD_STAMP =
  (import.meta.env?.VITE_BUILD_STAMP as string | undefined) ||
  new Date().toISOString().slice(0, 16).replace('T', ' ')

/**
 * What this build can do, in the form you can read off the Profile screen.
 * Ordered so newer capabilities are listed last.
 */
export const APP_FEATURES = [
  'daily-life',
  'doctor-summary',
  'companion-links',
] as const

/** Shown next to the version so a stale cached shell is obvious immediately. */
export const APP_BUILD_LABEL = 'Preview build'
