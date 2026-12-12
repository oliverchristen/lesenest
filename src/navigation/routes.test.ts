import { describe, expect, it } from 'vitest'
import { routeFromHash } from './routes'

describe('routeFromHash', () => {
  it('maps hashes to pages', () => {
    expect(routeFromHash('#library').route).toBe('library')
    expect(routeFromHash('#privacy').route).toBe('privacy')
    expect(routeFromHash('#LIBRARY').route).toBe('library')
  })

  it('shows the start page for empty or unknown hashes', () => {
    expect(routeFromHash('').route).toBe('discover')
    expect(routeFromHash('#nothing').route).toBe('discover')
  })

  it('redirects the old privacy address', () => {
    expect(routeFromHash('#datenschutz')).toEqual({ route: 'privacy', canonical: '#privacy' })
  })
})
