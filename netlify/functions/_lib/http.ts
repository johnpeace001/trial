import type { HandlerResponse } from '@netlify/functions'

export function json(statusCode: number, body: unknown): HandlerResponse {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
    body: JSON.stringify(body),
  }
}

export function fail(statusCode: number, error: string, code?: string): HandlerResponse {
  return json(statusCode, { error, code })
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = process.env.EVORA_ALLOWED_ORIGIN?.trim()
  const resolved = allowed || origin || '*'
  return {
    'Access-Control-Allow-Origin': resolved,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    Vary: 'Origin',
  }
}

export function parseBody<T>(raw: string | null): T | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}
