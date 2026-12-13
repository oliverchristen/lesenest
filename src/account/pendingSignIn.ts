/**
 * A sign-in email that is on its way. Kept in localStorage so the code field is still there when the
 * reader comes back from the mail app, even if iOS reloaded the home-screen app in the meantime.
 */
export interface PendingSignIn {
  email: string
  sentAt: string
}

export const PENDING_SIGN_IN_KEY = 'lesenest/pending-sign-in'

/** Link and code in the email are valid for one hour (Supabase's default OTP expiry). */
const VALID_MS = 60 * 60 * 1000

export function loadPendingSignIn(now = new Date()): PendingSignIn | null {
  try {
    const raw = localStorage.getItem(PENDING_SIGN_IN_KEY)
    if (!raw) return null
    const pending = JSON.parse(raw) as Partial<PendingSignIn>
    if (typeof pending.email !== 'string' || typeof pending.sentAt !== 'string') return null
    const age = now.getTime() - new Date(pending.sentAt).getTime()
    if (!(age >= 0 && age < VALID_MS)) {
      localStorage.removeItem(PENDING_SIGN_IN_KEY)
      return null
    }
    return { email: pending.email, sentAt: pending.sentAt }
  } catch {
    return null
  }
}

export function savePendingSignIn(email: string, now = new Date()): void {
  try {
    localStorage.setItem(PENDING_SIGN_IN_KEY, JSON.stringify({ email, sentAt: now.toISOString() }))
  } catch {
    // Private mode or full storage: the code field just does not survive a reload.
  }
}

export function clearPendingSignIn(): void {
  try {
    localStorage.removeItem(PENDING_SIGN_IN_KEY)
  } catch {
    // Nothing to clear.
  }
}

/** The digits of a typed or pasted code ("123 456", "123-456"), or null when it cannot be one. */
export function normalizeSignInCode(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '')
  return /^\d{6,10}$/.test(digits) ? digits : null
}
