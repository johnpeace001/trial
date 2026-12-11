export interface FieldErrors {
  [key: string]: string | null
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i

export function validateEmail(value: string): string | null {
  if (!value.trim()) return 'Please enter your email address.'
  if (!EMAIL_RE.test(value.trim())) return 'That does not look like a complete email address.'
  return null
}

export function validatePassword(value: string, { strict = false } = {}): string | null {
  if (!value) return 'Please choose a password.'
  if (value.length < 8) return 'Use at least 8 characters.'
  if (strict) {
    if (!/[a-zA-Z]/.test(value)) return 'Include at least one letter.'
    if (!/[0-9]/.test(value)) return 'Include at least one number.'
  }
  return null
}

export function passwordStrength(value: string): { score: number; label: string } {
  let score = 0
  if (value.length >= 8) score += 1
  if (value.length >= 12) score += 1
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1
  if (/[0-9]/.test(value)) score += 1
  if (/[^a-zA-Z0-9]/.test(value)) score += 1
  const labels = ['Too short', 'Gentle', 'Steady', 'Good', 'Strong', 'Excellent']
  return { score, label: labels[Math.min(score, labels.length - 1)] }
}

export function validateName(value: string): string | null {
  if (!value.trim()) return 'Please tell us what to call you.'
  if (value.trim().length < 2) return 'Use at least two characters.'
  if (value.trim().length > 40) return 'Please keep it under 40 characters.'
  return null
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  if (m < 1 || m > 12 || d < 1 || d > 31) return false
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

/** Human message for provider errors, without leaking account existence. */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login') || m.includes('invalid credentials') || m.includes('401'))
    return 'Those details do not match an EVORA account.'
  if (m.includes('email not confirmed')) return 'Please confirm your email, then sign in.'
  if (m.includes('already registered') || m.includes('user already'))
    return 'An account already exists with this email. Try signing in instead.'
  if (m.includes('rate limit') || m.includes('too many'))
    return 'Too many attempts. Please wait a moment and try again.'
  if (m.includes('network') || m.includes('fetch'))
    return 'We could not reach EVORA. Check your connection and try again.'
  return message
}
