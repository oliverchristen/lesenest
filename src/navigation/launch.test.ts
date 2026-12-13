import { describe, expect, it } from 'vitest'
import { launchHash } from './launch'

describe('launchHash', () => {
  it('sends an installed app that opens on the old start page to the library', () => {
    expect(launchHash('#discover', true)).toBe('#library')
  })

  it('leaves the browser and every other page alone', () => {
    expect(launchHash('#discover', false)).toBeNull()
    expect(launchHash('#library', true)).toBeNull()
    expect(launchHash('#privacy', true)).toBeNull()
    expect(launchHash('', true)).toBeNull()
  })
})
