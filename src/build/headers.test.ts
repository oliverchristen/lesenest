import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, headersFile, supabaseOrigin } from './headers'

describe('supabaseOrigin', () => {
  it('keeps only the origin of the project URL', () => {
    expect(supabaseOrigin('https://abcd.supabase.co/')).toBe('https://abcd.supabase.co')
  })

  it('ignores missing or unusable URLs', () => {
    expect(supabaseOrigin(undefined)).toBeNull()
    expect(supabaseOrigin('')).toBeNull()
    expect(supabaseOrigin('not a url')).toBeNull()
    expect(supabaseOrigin('javascript:alert(1)')).toBeNull()
  })
})

describe('contentSecurityPolicy', () => {
  it('allows the configured Supabase project', () => {
    expect(contentSecurityPolicy('https://abcd.supabase.co')).toContain('connect-src \'self\' https://openlibrary.org https://services.dnb.de https://helveticat.nb.admin.ch https://www.gutenberg.org https://api.open-meteo.com https://abcd.supabase.co;')
  })

  it('allows no Supabase project without accounts', () => {
    expect(contentSecurityPolicy()).not.toContain('supabase')
  })

  it('blocks plugins, framing and inline scripts', () => {
    const csp = contentSecurityPolicy()
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval';")
  })
})

it('applies the headers to every path', () => {
  expect(headersFile().startsWith('/*\n  Content-Security-Policy: ')).toBe(true)
})
