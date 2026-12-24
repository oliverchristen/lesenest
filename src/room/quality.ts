/**
 * How much the 3D room asks of the device. Weaker phones start lower, and the room steps down by
 * itself when it cannot keep a smooth frame rate, and up again when it runs smoothly for a while.
 * Browsers (Safari above all) do not say which device or graphics chip they run on, so measuring the
 * frame rate is the only reliable way to know. Shadows and small lights go first: a blurred picture
 * is the last resort.
 */
export type Quality = 0 | 1 | 2 | 3 | 4

/** The lowest level. Still too slow there, and the library leaves the room for the flat shelves. */
export const LOWEST: Quality = 4

export interface QualitySettings {
  /** Upper limit for the device pixel ratio. */
  maxPixelRatio: number
  shadows: boolean
  /** Size of each shadow map, when there are shadows. */
  shadowMapSize: number
  /** All the small glowing lamp lights; without them only the main lights and the fire light the room. */
  lampLights: boolean
}

export const QUALITY: Record<Quality, QualitySettings> = {
  0: { maxPixelRatio: 2, shadows: true, shadowMapSize: 1024, lampLights: true },
  1: { maxPixelRatio: 1.75, shadows: true, shadowMapSize: 512, lampLights: true },
  2: { maxPixelRatio: 1.75, shadows: false, shadowMapSize: 512, lampLights: true },
  3: { maxPixelRatio: 1.5, shadows: false, shadowMapSize: 512, lampLights: false },
  4: { maxPixelRatio: 0.75, shadows: false, shadowMapSize: 512, lampLights: false },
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
/** Still pleasant enough to look around, when lowering the quality does not make it any faster. */
const USABLE_FRAME = 1 / 24
/** Frames this fast leave room to try the next better level. */
const SMOOTH_FRAME = 1 / 50
/** Smooth windows in a row before a better level is tried. */
const SMOOTH_WINDOWS = 2
/** A step down that leaves more than this share of the frame time did not help. */
const NO_HELP = 0.9
/**
 * A frame this long is a stall. Hidden tabs never get here: the room's timer pauses with the page.
 * Two stalls in one window mean the device is overwhelmed, whatever the average says.
 */
const STALL = 1
const STALLS = 2
/** Longer gaps are a paused debugger or a sleeping device, not rendering. */
const GAP = 30

/** Watches frame times and gives the average of every {@link WINDOW} seconds. */
export class FrameWatch {
  private warm = 0
  private sum = 0
  private count = 0
  private stalls = 0

  /**
   * Takes the seconds since the last frame. At the end of a window it returns the average seconds per
   * frame, Infinity when the room hangs, otherwise null.
   */
  add(dt: number): number | null {
    if (dt > GAP) return null
    if (this.warm < WARM_UP) {
      this.warm += dt
      return null
    }
    if (dt > STALL) {
      // Before, such frames were taken for a hidden tab and ignored, so a room drawing less than one
      // frame a second never stepped down and seemed to hang.
      this.stalls += 1
      if (this.stalls < STALLS) return null
      this.reset()
      return Infinity
    }
    this.sum += dt
    this.count += 1
    if (this.sum < WINDOW) return null
    const average = this.sum / this.count
    this.sum = 0
    this.count = 0
    this.stalls = 0
    return average
  }

  /** Starts over, with a new warm-up. */
  reset(): void {
    this.warm = 0
    this.sum = 0
    this.count = 0
    this.stalls = 0
  }
}

/** What is remembered between visits. */
export interface QualityMemory {
  level: Quality
  /** The best level that turned out too slow, or -1. The room does not climb back to it. */
  failed: number
  /** The browser limits the frame rate (such as battery saving), so a lower rate is no reason to step down. */
  capped: boolean
}

/** Picks the quality level from the measured frame times. */
export class QualityPilot {
  level: Quality
  private best: Quality
  private failed: number
  private capped: boolean
  /** The last step down, to see whether it helped. */
  private stepped: { from: Quality; average: number; failed: number } | null = null
  private smooth = 0

  /** best: where this device starts without a memory; the room never climbs above it. */
  constructor(best: Quality, memory: QualityMemory | null = null) {
    this.best = best
    this.level = memory?.level ?? best
    this.failed = memory?.failed ?? -1
    this.capped = memory?.capped ?? false
  }

  get memory(): QualityMemory {
    return { level: this.level, failed: this.failed, capped: this.capped }
  }

  /**
   * Takes the average of one window. busy: the room drew every frame of it, so smooth frames mean
   * something. 'change' means {@link level} is a new one, 'give-up' that even the lowest is too slow.
   */
  judge(average: number, busy: boolean): 'change' | 'give-up' | null {
    const usable = average <= USABLE_FRAME
    if (average <= SLOW_FRAME || (this.capped && usable)) {
      this.stepped = null
      this.smooth = busy && average <= SMOOTH_FRAME ? this.smooth + 1 : 0
      return null
    }
    this.smooth = 0
    if (this.stepped && usable && average > this.stepped.average * NO_HELP) {
      // Less work, same frame rate: the browser sets the pace, not the room. Back to the sharper picture.
      this.capped = true
      this.level = this.stepped.from
      this.failed = this.stepped.failed
      this.stepped = null
      return 'change'
    }
    if (this.level === LOWEST) return usable ? null : 'give-up'
    this.stepped = { from: this.level, average, failed: this.failed }
    this.failed = Math.max(this.failed, this.level)
    this.level = (this.level + 1) as Quality
    return 'change'
  }

  /** One level better, if the room has been running smoothly and that level has not failed. */
  climb(): boolean {
    if (this.smooth < SMOOTH_WINDOWS || this.level <= Math.max(this.best, this.failed + 1)) return false
    this.smooth = 0
    this.stepped = null
    this.level = (this.level - 1) as Quality
    return true
  }

  /** The room cannot run here at all. */
  giveUp(): void {
    this.level = LOWEST
    this.failed = LOWEST - 1
  }
}

/** Hints from the running browser. */
export function deviceHints(): DeviceHints {
  return {
    cores: navigator.hardwareConcurrency || undefined,
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    touch: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
  }
}

const KEY = 'lesenest/room-quality/v2'
/** Written by older versions, which never found back to a sharp picture. */
const OLD_KEY = 'lesenest/room-quality'
/** After this long the room measures afresh: the device may just have been hot or busy. */
const REMEMBER_MS = 7 * 24 * 60 * 60 * 1000

/** What a previous visit found out, so the room does not stutter again before stepping down. */
export function storedQuality(now = Date.now()): QualityMemory | null {
  try {
    localStorage.removeItem(OLD_KEY)
    const { level, failed, capped, at } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<QualityMemory & { at: number }>
    if (typeof level !== 'number' || !(level in QUALITY) || typeof failed !== 'number' || typeof at !== 'number') return null
    return now - at < REMEMBER_MS ? { level, failed, capped: capped === true } : null
  } catch {
    return null
  }
}

export function storeQuality(memory: QualityMemory, now = Date.now()): void {
  try { localStorage.setItem(KEY, JSON.stringify({ ...memory, at: now })) } catch { /* not stored */ }
}
