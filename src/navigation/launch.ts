/**
 * The installed app starts in the library, where the visitor flies in. Installs made before the start
 * page moved still open on «#discover», and some systems (iOS) never update an installed app's start
 * address, so a start on «#discover» as an installed app is taken as a start and goes to the library.
 * Runs before anything else reads the address.
 */
export function launchHash(hash: string, standalone: boolean): string | null {
  return standalone && hash.toLowerCase() === '#discover' ? '#library' : null
}

function standalone(): boolean {
  try {
    return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  } catch {
    return false
  }
}

if (typeof window !== 'undefined') {
  const next = launchHash(window.location.hash, standalone())
  if (next) history.replaceState(null, '', next)
}
