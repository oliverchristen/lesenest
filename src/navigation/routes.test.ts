import { describe, expect, it } from 'vitest'
import { hashFor, libraryModeFromHash, routeFromHash } from './routes'

describe('routeFromHash', () => {
  it('maps hashes to pages', () => {
    expect(routeFromHash('#library').route).toBe('library')
    expect(routeFromHash('#discover').route).toBe('discover')
    expect(routeFromHash('#privacy').route).toBe('privacy')
    expect(routeFromHash('#LIBRARY').route).toBe('library')
  })

  it('shows the start page for empty or unknown hashes', () => {
    expect(routeFromHash('').route).toBe('library')
    expect(routeFromHash('#nothing').route).toBe('library')
  })

  it('redirects the old privacy address', () => {
    expect(routeFromHash('#datenschutz')).toEqual({ route: 'privacy', canonical: '#privacy' })
  })
})

describe('library views', () => {
  it('tells the 3D room and the list apart', () => {
    expect(routeFromHash('#library/list')).toEqual({ route: 'library', canonical: null })
    expect(libraryModeFromHash('#library/list')).toBe('list')
    expect(libraryModeFromHash('#library')).toBe('room')
  })

  it('opens the room on the start page and asks for no view on other pages', () => {
    expect(libraryModeFromHash('')).toBe('room')
    expect(libraryModeFromHash('#discover')).toBeNull()
    expect(libraryModeFromHash('#privacy')).toBeNull()
  })

  it('gives every view an address that leads back to it', () => {
    for (const mode of ['room', 'list'] as const) {
      expect(libraryModeFromHash(`#${hashFor('library', mode)}`)).toBe(mode)
    }
    expect(hashFor('discover', 'list')).toBe('discover')
  })
})
