/**
 * Security headers for Cloudflare Pages (dist/_headers). Written at build time so the
 * Content-Security-Policy names the Supabase project the build talks to, and nothing else.
 */

/** Where book covers come from. covers.openlibrary.org redirects to archive.org's image servers. */
const IMAGE_SOURCES = ['https://covers.openlibrary.org', 'https://archive.org', 'https://*.archive.org', 'https://www.gutenberg.org']

/** Catalogue searches and the live weather, fetched from the browser. */
const API_SOURCES = ['https://openlibrary.org', 'https://services.dnb.de', 'https://helveticat.nb.admin.ch', 'https://www.gutenberg.org', 'https://api.open-meteo.com']

/** The origin of the Supabase project URL, or null when the build has no (valid) URL. */
export function supabaseOrigin(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.origin : null
  } catch {
    return null
  }
}

export function contentSecurityPolicy(supabaseUrl?: string): string {
  const supabase = supabaseOrigin(supabaseUrl)
  const connect = ["'self'", ...API_SOURCES, ...(supabase ? [supabase] : [])]
  return [
    "default-src 'self'",
    // The barcode scanner's ZXing fallback is WebAssembly.
    "script-src 'self' 'wasm-unsafe-eval'",
    // React sets inline styles (shelf colours, tooltip position); Vite inlines small assets as data: URLs.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: " + IMAGE_SOURCES.join(' '),
    "font-src 'self' data:",
    'connect-src ' + connect.join(' '),
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export function headersFile(supabaseUrl?: string): string {
  return [
    '/*',
    `  Content-Security-Policy: ${contentSecurityPolicy(supabaseUrl)}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    // The ISBN scanner needs the camera, the live weather a rough location; nothing else needs a device.
    '  Permissions-Policy: camera=(self), microphone=(), geolocation=(self), payment=(), usb=()',
    '  Cross-Origin-Opener-Policy: same-origin',
    '',
    // The service worker and the page must never come stale from a cache, or updates would not arrive.
    '/sw.js',
    '  Cache-Control: no-cache',
    '/',
    '  Cache-Control: no-cache',
    '/index.html',
    '  Cache-Control: no-cache',
    '',
  ].join('\n')
}
