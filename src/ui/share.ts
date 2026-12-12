export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed'

/** The app's own address, without the page inside it: shared links open on the start page. */
export function appUrl(location: Pick<Location, 'origin' | 'pathname'>): string {
  return location.origin + location.pathname.replace(/index\.html$/, '')
}

/** Only a hosted app can be shared; the single-file build opens from disk. */
export function canShareApp(location: Pick<Location, 'protocol'>): boolean {
  return location.protocol === 'https:' || location.protocol === 'http:'
}

/**
 * Opens the device's share sheet (messages, mail, WhatsApp …). Where there is none, as in most
 * desktop browsers, the link is copied instead.
 */
export async function shareApp(data: { title: string; text: string; url: string }, nav: Navigator = navigator): Promise<ShareResult> {
  if (typeof nav.share === 'function') {
    try {
      await nav.share(data)
      return 'shared'
    } catch (error) {
      // Closing the share sheet is not an error.
      if ((error as Error).name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await nav.clipboard.writeText(data.url)
    return 'copied'
  } catch {
    return 'failed'
  }
}
