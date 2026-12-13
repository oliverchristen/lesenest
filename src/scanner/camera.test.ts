import { describe, expect, it } from 'vitest'
import { canRetry, cameraErrorStatus } from './camera'

const error = (name: string) => Object.assign(new Error(name), { name })

describe('cameraErrorStatus', () => {
  it('treats a refused permission as denied', () => {
    expect(cameraErrorStatus(error('NotAllowedError'))).toBe('denied')
    expect(cameraErrorStatus(error('SecurityError'))).toBe('denied')
  })

  it('treats a camera held elsewhere as busy', () => {
    expect(cameraErrorStatus(error('NotReadableError'))).toBe('busy')
    expect(cameraErrorStatus(error('AbortError'))).toBe('busy')
  })

  it('treats anything else as no camera', () => {
    expect(cameraErrorStatus(error('NotFoundError'))).toBe('unavailable')
    expect(cameraErrorStatus(error('OverconstrainedError'))).toBe('unavailable')
    expect(cameraErrorStatus(null)).toBe('unavailable')
    expect(cameraErrorStatus('oops')).toBe('unavailable')
  })
})

describe('canRetry', () => {
  it('offers a retry only where one can help', () => {
    expect(canRetry('denied')).toBe(true)
    expect(canRetry('busy')).toBe(true)
    expect(canRetry('stuck')).toBe(true)
    expect(canRetry('unavailable')).toBe(false)
    expect(canRetry('starting')).toBe(false)
    expect(canRetry('scanning')).toBe(false)
  })
})
