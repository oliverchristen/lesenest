import { describe, expect, it } from 'vitest'
import { newerVersion } from './newVersion'

const own = '9fb9b81e326c3e5fbe336599f5f94c107a5f60191a370f1254bd5f53be233163'
const other = 'a'.repeat(64)

describe.each([['64 digits', own, other], ['40 digits', own.slice(0, 40), other.slice(0, 40)]])('newerVersion, commits with %s', (_name, own, other) => {
  it('finds another version', () => expect(newerVersion(`${other}\n`, own)).toBe(other))
  it('ignores the version that runs', () => expect(newerVersion(`${own}\n`, own)).toBeNull())
  it('ignores an answer that is not a commit', () => {
    // Cloudflare Pages may answer a missing file with the start page.
    expect(newerVersion('<!doctype html><title>Lesenest</title>', own)).toBeNull()
    expect(newerVersion('', own)).toBeNull()
    expect(newerVersion('dev', own)).toBeNull()
  })
})
