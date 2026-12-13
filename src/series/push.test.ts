import { describe, expect, it } from 'vitest'
import { isAppleMobile, keyBytes, toDevice } from './push'

describe('push', () => {
  it('decodes the base64url VAPID key', () => {
    expect([...keyBytes('AQID_-8')]).toEqual([1, 2, 3, 255, 239])
  })

  it('takes endpoint and keys from a subscription', () => {
    expect(toDevice({ endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } })).toEqual({ endpoint: 'https://push.example/1', p256dh: 'p', auth: 'a' })
    expect(toDevice({ endpoint: 'https://push.example/1' })).toBeNull()
  })

  it('recognises iPhones and iPads, also iPads that say they are a Mac', () => {
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 })).toBe(true)
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(true)
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })).toBe(false)
  })
})
