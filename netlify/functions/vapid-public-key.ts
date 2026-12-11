/**
 * Exposes ONLY the public half of the VAPID pair, so a deployment can rotate
 * keys without rebuilding the frontend. The private key never leaves the server.
 */
import type { Handler } from '@netlify/functions'
import { fail, json } from './_lib/http'

export const handler: Handler = async () => {
  const publicKey = process.env.VAPID_PUBLIC_KEY
  if (!publicKey) return fail(503, 'Push keys are not configured.', 'missing_vapid')
  return json(200, { publicKey })
}
