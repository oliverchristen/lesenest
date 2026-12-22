import { useSyncExternalStore } from 'react'
import { isAppleMobile } from '../series/push'
import { PERSONAL_FROM } from '../suggestions/taste'

/**
 * The offer to put Lesenest on the home screen of a phone. It comes once the reader has shown interest
 * (a few books in the library), never on the first look, and gives up for good after two «Later».
 *
 * Android and other Chromium browsers bring their own install dialog, which the app keeps and opens on
 * «Install». Safari on iPhone and iPad has none, so the card shows the two taps instead. Chrome on Android 8
 * and older installs an app that crashes on start, so the card shows how to add a shortcut there.
 */

/** Books in the library before the offer comes: the same point at which «For you» becomes personal. */
export const OFFER_FROM = PERSONAL_FROM
/** Days the offer rests after «Later». */
export const REST_DAYS = 14
/** After this many «Later» the offer never comes back. */
export const MAX_DECLINES = 2

/** How this device installs: the browser's own dialog, the steps in Safari's share menu, or a shortcut from Chrome's menu. */
export type InstallWay = 'prompt' | 'ios' | 'shortcut'

export interface InstallEnv {
  /** Already running from the home screen. */
  standalone: boolean
  /** A phone or tablet: a touch screen as the main pointer. */
  mobile: boolean
  apple: boolean
  /** The browser has offered its install dialog. */
  canPrompt: boolean
  /** Whether an app installed by this browser crashes on start; null while the browser has not said yet. */
  brokenApps: boolean | null
}

export function installWay(env: InstallEnv): InstallWay | null {
  if (env.standalone || !env.mobile) return null
  if (env.canPrompt) return env.brokenApps === null ? null : env.brokenApps ? 'shortcut' : 'prompt'
  if (env.apple) return 'ios'
  return null
}

export interface InstallMemory {
  declines: number
  /** First day (YYYY-MM-DD) the offer may come again after «Later». */
  restUntil: string | null
  /** Installed from the offer or the browser menu. */
  installed: boolean
  /** Added as a shortcut. Apart from `installed`, which may stand for an app that never started. */
  shortcut: boolean
}

export const FRESH: InstallMemory = { declines: 0, restUntil: null, installed: false, shortcut: false }

/** Whether the card may come now. `day` is today as YYYY-MM-DD. */
export function offerInstall(count: number, memory: InstallMemory, day: string, way: InstallWay = 'prompt'): boolean {
  const done = way === 'shortcut' ? memory.shortcut : memory.installed
  if (count < OFFER_FROM || done || memory.declines >= MAX_DECLINES) return false
  return memory.restUntil === null || day >= memory.restUntil
}

export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}

/** The memory after «Later» (or after the browser's own dialog was closed without installing). */
export function declineInstall(memory: InstallMemory, day: string): InstallMemory {
  return { ...memory, declines: memory.declines + 1, restUntil: addDays(day, REST_DAYS) }
}

const KEY = 'lesenest/install-offer'

export function loadInstallMemory(storage: Pick<Storage, 'getItem'> | null = safeStorage()): InstallMemory {
  try {
    const raw = storage?.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<InstallMemory>
      return {
        declines: typeof parsed.declines === 'number' ? parsed.declines : 0,
        restUntil: typeof parsed.restUntil === 'string' ? parsed.restUntil : null,
        installed: parsed.installed === true,
        shortcut: parsed.shortcut === true,
      }
    }
  } catch {
    // Unreadable: as for a new visitor.
  }
  return FRESH
}

export function saveInstallMemory(memory: InstallMemory, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(memory))
  } catch {
    // Not stored: the offer may come once more.
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

// ---------- Android versions that cannot start the installed app ----------

/** The part of the User-Agent Client Hints used here; not in the DOM typings. */
export interface AgentHints {
  platform: string
  brands: { brand: string }[]
  getHighEntropyValues: (hints: string[]) => Promise<{ platformVersion?: string }>
}

/** First Android version that can read the DEX format (039) of the app shell Chrome installs. */
const FIRST_WORKING_ANDROID = 9

/**
 * Whether apps installed by this browser crash on start: Chrome on Android 8 and older. The version comes from
 * the client hints, because Chrome's user agent string names Android 10 on every device.
 */
export async function hasBrokenApps(agent: AgentHints | undefined): Promise<boolean> {
  if (!agent || agent.platform !== 'Android' || !agent.brands.some(({ brand }) => brand === 'Google Chrome')) return false
  try {
    const { platformVersion } = await agent.getHighEntropyValues(['platformVersion'])
    const major = Number.parseInt(platformVersion ?? '', 10)
    return major > 0 && major < FIRST_WORKING_ANDROID
  } catch {
    return false
  }
}

let brokenApps: boolean | null = null

// ---------- the browser's install dialog ----------

/** Chromium's install event; not in the DOM typings. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

/**
 * Keeps the browser's install event for the card. Runs on import, because Chromium fires it early,
 * often before the app has drawn anything.
 */
if (typeof window !== 'undefined') {
  void hasBrokenApps((navigator as Navigator & { userAgentData?: AgentHints }).userAgentData).then((broken) => {
    brokenApps = broken
    notify()
  })
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keeps Chrome's own mini bar away: the card asks at a better moment.
    event.preventDefault()
    deferred = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    saveInstallMemory({ ...loadInstallMemory(), installed: true })
    notify()
  })
}

/** Opens the browser's install dialog; 'unavailable' when it has none (any more). */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferred
  if (!event) return 'unavailable'
  // The event can be used only once.
  deferred = null
  notify()
  try {
    await event.prompt()
    return (await event.userChoice).outcome
  } catch {
    return 'unavailable'
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function currentEnv(): InstallEnv {
  return {
    standalone: matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    mobile: matchMedia('(pointer: coarse)').matches,
    apple: isAppleMobile(),
    canPrompt: deferred !== null,
    brokenApps,
  }
}

/** How this device can install Lesenest right now, or null when it cannot or already did. */
export function useInstallWay(): InstallWay | null {
  // The single-file build opens from disk, and an app needs a secure origin: nothing to install there.
  const possible = import.meta.env.MODE !== 'single' && window.isSecureContext && typeof window.matchMedia === 'function'
  return useSyncExternalStore(subscribe, () => (possible ? installWay(currentEnv()) : null), () => null)
}
