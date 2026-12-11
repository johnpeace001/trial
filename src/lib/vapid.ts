import { env, hasVapidPublicKey } from './env'
import { apiUrl } from './http'

/**
 * Prefer the build-time public key; fall back to asking the deployment for it,
 * which lets VAPID keys be rotated without a frontend rebuild.
 */
let cached: string | null = env.vapidPublicKey || null

export async function resolveVapidPublicKey(): Promise<string | null> {
  if (cached && !cached.includes('BPublicKeyOnly')) return cached
  try {
    const response = await fetch(apiUrl('/api/vapid-public-key'))
    if (!response.ok) return null
    const data = (await response.json()) as { publicKey?: string }
    if (data.publicKey) {
      cached = data.publicKey
      return cached
    }
  } catch {
    /* offline or not deployed — fall through */
  }
  return hasVapidPublicKey ? env.vapidPublicKey : null
}
