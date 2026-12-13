/**
 * How much the 3D room asks of the device. Weaker phones start lower, and the room steps down by
 * itself when it cannot keep a smooth frame rate. It never steps up again during a visit.
 */
export type Quality = 0 | 1 | 2

export interface QualitySettings {
  /** Upper limit for the device pixel ratio. */
  maxPixelRatio: number
  shadows: boolean
  /** Size of each shadow map, when there are shadows. */
  shadowMapSize: number
}

export const QUALITY: Record<Quality, QualitySettings> = {
  0: { maxPixelRatio: 1.75, shadows: true, shadowMapSize: 1024 },
  1: { maxPixelRatio: 1.25, shadows: true, shadowMapSize: 512 },
  2: { maxPixelRatio: 1, shadows: false, shadowMapSize: 512 },
}

export interface DeviceHints {
  /** navigator.hardwareConcurrency: number of CPU cores, if known. */
  cores?: number
  /** navigator.deviceMemory: rough RAM in GB, if known (Chrome only). */
  memory?: number
  /** Finger instead of mouse: a phone or tablet. */
  touch: boolean
}

/** Where to start, from what the browser tells about the device. */
export function initialQuality({ cores, memory, touch }: DeviceHints): Quality {
  if ((cores !== undefined && cores <= 2) || (memory !== undefined && memory <= 2)) return 2
  if ((cores !== undefined && cores <= 4) || (memory !== undefined && memory <= 4)) return 1
  // Phones are fast these days, but their screens have many pixels and they run on battery.
  return touch ? 1 : 0
}

/** Seconds ignored after the start and after each step down: shaders compile, textures upload. */
const WARM_UP = 2
/** Seconds of frames averaged for one decision. */
const WINDOW = 3
/** Slower than about 36 frames per second on average counts as stuttering. */
const SLOW_FRAME = 1 / 36
/** Longer gaps are a hidden tab or a paused page, not slow rendering. */
const GAP = 1

/** Watches frame times and says when the room should step down a level. */
export class FrameWatch {
  private warm = 0
  private sum = 0
  private count = 0

  /** Takes the seconds since the last frame; true when the last {@link WINDOW} seconds were too slow. */
  add(dt: number): boolean {
    if (dt > GAP) return false
    if (this.warm < WARM_UP) {
      this.warm += dt
      return false
    }
    this.sum += dt
    this.count += 1
    if (this.sum < WINDOW) return false
    const slow = this.sum / this.count > SLOW_FRAME
    this.reset()
    return slow
  }

  /** Starts over, with a new warm-up. */
  reset(): void {
    this.warm = 0
    this.sum = 0
    this.count = 0
  }
}

/**
 * Whether the library starts as flat shelves instead of the 3D room: on phones that would only run
 * the room at its lowest level anyway, so the start is quick. The room stays one tap away.
 */
export function startsFlat(hints: DeviceHints, stored: Quality | null): boolean {
  return hints.touch && (stored === 2 || initialQuality(hints) === 2)
}

/** Hints from the running browser. */
export function deviceHints(): DeviceHints {
  return {
    cores: navigator.hardwareConcurrency || undefined,
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    touch: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
  }
}

const KEY = 'lesenest/room-quality'

/** The level a previous visit ended on, so the room does not stutter again before stepping down. */
export function storedQuality(): Quality | null {
  try {
    const value = Number(localStorage.getItem(KEY))
    return value === 1 || value === 2 ? value : null
  } catch {
    return null
  }
}

export function storeQuality(quality: Quality): void {
  try { localStorage.setItem(KEY, String(quality)) } catch { /* not stored */ }
}
