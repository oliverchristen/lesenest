/**
 * How much the 3D room asks of the device. Weaker phones start lower, and the room steps down by
 * itself when it cannot keep a smooth frame rate. It never steps up again during a visit. Browsers
 * (Safari above all) do not say which device or graphics chip they run on, so measuring the frame
 * rate is the only reliable way to know.
 */
export type Quality = 0 | 1 | 2 | 3

/** The lowest level. Still too slow there, and the library leaves the room for the flat shelves. */
export const LOWEST: Quality = 3

export interface QualitySettings {
  /** Upper limit for the device pixel ratio. */
  maxPixelRatio: number
  shadows: boolean
  /** Size of each shadow map, when there are shadows. */
  shadowMapSize: number
  /** Comic contours: they draw every object a second time. */
  outline: boolean
  /** All the small glowing lamp lights; without them only the main lights and the fire light the room. */
  lampLights: boolean
}

export const QUALITY: Record<Quality, QualitySettings> = {
  0: { maxPixelRatio: 1.75, shadows: true, shadowMapSize: 1024, outline: true, lampLights: true },
  1: { maxPixelRatio: 1.25, shadows: true, shadowMapSize: 512, outline: true, lampLights: true },
  2: { maxPixelRatio: 1, shadows: false, shadowMapSize: 512, outline: true, lampLights: true },
  3: { maxPixelRatio: 0.75, shadows: false, shadowMapSize: 512, outline: false, lampLights: false },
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
/**
 * A frame this long is a stall. Hidden tabs never get here: the room's timer pauses with the page.
 * Two stalls in one window mean the device is overwhelmed, whatever the average says.
 */
const STALL = 1
const STALLS = 2
/** Longer gaps are a paused debugger or a sleeping device, not rendering. */
const GAP = 30

/** Watches frame times and says when the room should step down a level. */
export class FrameWatch {
  private warm = 0
  private sum = 0
  private count = 0
  private stalls = 0

  /** Takes the seconds since the last frame; true when the last {@link WINDOW} seconds were too slow. */
  add(dt: number): boolean {
    if (dt > GAP) return false
    if (this.warm < WARM_UP) {
      this.warm += dt
      return false
    }
    if (dt > STALL) {
      // Before, such frames were taken for a hidden tab and ignored, so a room drawing less than one
      // frame a second never stepped down and seemed to hang.
      this.stalls += 1
      if (this.stalls < STALLS) return false
      this.reset()
      return true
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
    this.stalls = 0
  }
}

/**
 * Whether the library starts as flat shelves instead of the 3D room: on phones that would only run
 * the room at a low level anyway, so the start is quick, and on any device where the room was too
 * slow even at its lowest level. The room stays one tap away.
 */
export function startsFlat(hints: DeviceHints, stored: Quality | null): boolean {
  if (stored === LOWEST) return true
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
    return value === 1 || value === 2 || value === 3 ? value : null
  } catch {
    return null
  }
}

export function storeQuality(quality: Quality): void {
  try { localStorage.setItem(KEY, String(quality)) } catch { /* not stored */ }
}
