// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { PENDING_SIGN_IN_KEY, clearPendingSignIn, loadPendingSignIn, normalizeSignInCode, savePendingSignIn } from './pendingSignIn'

describe('pending sign-in', () => {
  const sent = new Date('2026-12-13T14:00:00.000Z')

  beforeEach(() => localStorage.clear())

  it('keeps the address for an hour', () => {
    savePendingSignIn('leser@example.ch', sent)
    expect(loadPendingSignIn(new Date('2026-12-13T14:59:00.000Z'))).toEqual({ email: 'leser@example.ch', sentAt: sent.toISOString() })
  })

  it('forgets it once link and code have expired', () => {
    savePendingSignIn('leser@example.ch', sent)
    expect(loadPendingSignIn(new Date('2026-12-13T15:00:00.000Z'))).toBeNull()
    expect(localStorage.getItem(PENDING_SIGN_IN_KEY)).toBeNull()
  })

  it('ignores broken entries and can be cleared', () => {
    localStorage.setItem(PENDING_SIGN_IN_KEY, '{nope')
    expect(loadPendingSignIn(sent)).toBeNull()
    savePendingSignIn('leser@example.ch', sent)
    clearPendingSignIn()
    expect(loadPendingSignIn(sent)).toBeNull()
  })
})

describe('sign-in code', () => {
  it('accepts typed and pasted codes', () => {
    expect(normalizeSignInCode('123456')).toBe('123456')
    expect(normalizeSignInCode(' 123 456 ')).toBe('123456')
    expect(normalizeSignInCode('123-456')).toBe('123456')
    expect(normalizeSignInCode('12345678')).toBe('12345678')
  })

  it('rejects anything else', () => {
    expect(normalizeSignInCode('12345')).toBeNull()
    expect(normalizeSignInCode('12a456')).toBeNull()
    expect(normalizeSignInCode('')).toBeNull()
  })
})
