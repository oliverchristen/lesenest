import { ENTRANCE_DEPTH } from './layout'

/**
 * The way into the library when the app starts: a flight down to the chalet, the door opens and the
 * visitor steps inside. 'full' is the first start in a browser session, 'short' (only the door) every
 * later start in the same session. 'fade' just fades the room in: for reduced motion and weak devices.
 */
export type EntryKind = 'full' | 'short'
export type EntryStart = EntryKind | 'fade'

export interface EntryChoice {
  reducedMotion: boolean
  /** The room's quality level; from 2 on the flight would stutter. */
  quality: number
  /** The flight was already shown in this browser session. */
  seenThisSession: boolean
}

export function chooseEntry({ reducedMotion, quality, seenThisSession }: EntryChoice): EntryStart {
  if (reducedMotion || quality >= 2) return 'fade'
  return seenThisSession ? 'short' : 'full'
}

/** Seconds each way in takes. */
export const ENTRY_DURATION: Record<EntryKind, number> = { full: 6.3, short: 3.3 }

const EYE = 1.6
/** The porch in front of the door, at floor height; three steps lead down to the snow. */
export const PORCH = { depth: 2.1, steps: 3, stepDepth: 0.3, ground: -0.6 }
/** The doorway in the back wall; the door hinges on its right edge (seen from inside). */
export const DOORWAY = { x: 0.4, width: 1.0, height: 2.15 }
/** Where the visitor stands once inside: a step past the start, so the closing door clears them. */
export const ENTRY_END = { x: 0.35, y: EYE, z: ENTRANCE_DEPTH - 1.4, yaw: 0, pitch: -0.06 }
/** Fully open door angle, as the door's rotation about its hinge. */
export const DOOR_OPEN = -1.5

export interface EntryPose {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  /** Door rotation about its hinge: 0 closed, {@link DOOR_OPEN} open. */
  door: number
}

type V3 = [number, number, number]

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}
const easeInOut = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2
}
const phase = (t: number, from: number, to: number) => (t - from) / (to - from)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

/** Centripetal-free Catmull-Rom through the points, with the end points doubled. */
function spline(points: V3[], t: number): V3 {
  const n = points.length - 1
  const f = Math.min(0.9999, Math.max(0, t)) * n
  const i = Math.floor(f)
  const u = f - i
  const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(n, i + 2)]
  return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u)) as V3
}

/** On the porch, facing the door. */
const DOORSTEP: V3 = [DOORWAY.x, EYE, ENTRANCE_DEPTH + 1.6]
/** From high above the trees down onto the porch. */
const FLIGHT: V3[] = [[11, 12.5, ENTRANCE_DEPTH + 31], [7.5, 8, ENTRANCE_DEPTH + 20], [3.5, 4, ENTRANCE_DEPTH + 10], DOORSTEP]
const HOUSE: V3 = [0, 3, 2]
const DOOR_TARGET: V3 = [DOORWAY.x, 1.3, ENTRANCE_DEPTH + 0.1]
const END_TARGET: V3 = [ENTRY_END.x, ENTRY_END.y - Math.tan(-ENTRY_END.pitch) * 12, ENTRY_END.z - 12]

/** Timeline in seconds for both ways in. */
const TIMES: Record<EntryKind, { flight: [number, number]; open: [number, number]; walk: [number, number]; close: [number, number] }> = {
  full: { flight: [0, 3.6], open: [3.2, 4.2], walk: [4.0, 5.8], close: [5.5, 6.3] },
  short: { flight: [0, 0], open: [0.2, 1.2], walk: [1.0, 2.8], close: [2.5, 3.3] },
}

/** Whether the door has not opened yet, `t` seconds into the way in: nothing inside can be seen. */
export function beforeDoorOpens(kind: EntryKind, t: number): boolean {
  return t < TIMES[kind].open[0]
}

/** Where the camera is, where it looks and how far the door is open, `t` seconds into the way in. */
export function entryPose(kind: EntryKind, t: number): EntryPose {
  const times = TIMES[kind]
  let pos: V3
  let target: V3
  const walk = easeInOut(phase(t, ...times.walk))
  if (t < times.walk[0] || walk === 0) {
    const flight = kind === 'full' ? easeInOut(phase(t, ...times.flight)) : 1
    pos = spline(FLIGHT, flight)
    target = lerp3(HOUSE, DOOR_TARGET, smooth(kind === 'full' ? phase(t, 0, times.flight[1] - 0.5) : 1))
  } else {
    pos = lerp3(DOORSTEP, [ENTRY_END.x, ENTRY_END.y, ENTRY_END.z], walk)
    target = lerp3(DOOR_TARGET, END_TARGET, smooth(phase(t, times.walk[0] + 0.4, times.walk[1])))
  }
  const dx = target[0] - pos[0], dy = target[1] - pos[1], dz = target[2] - pos[2]
  const door = DOOR_OPEN * (easeInOut(phase(t, ...times.open)) - easeInOut(phase(t, ...times.close)))
  return { x: pos[0], y: pos[1], z: pos[2], yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), door }
}
