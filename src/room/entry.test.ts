import { describe, expect, it } from 'vitest'
import { DOOR_OPEN, DOORWAY, ENTRY_DURATION, ENTRY_END, beforeDoorOpens, chooseEntry, entryPose, type EntryKind } from './entry'
import { ENTRANCE_DEPTH } from './layout'

const DOOR_HINGE = { x: DOORWAY.x + DOORWAY.width / 2, z: ENTRANCE_DEPTH }

describe('chooseEntry', () => {
  it('flies in on the first start of a session and only opens the door later on', () => {
    expect(chooseEntry({ reducedMotion: false, quality: 0, seenThisSession: false })).toBe('full')
    expect(chooseEntry({ reducedMotion: false, quality: 1, seenThisSession: true })).toBe('short')
  })

  it('only fades in for reduced motion and on weak devices', () => {
    expect(chooseEntry({ reducedMotion: true, quality: 0, seenThisSession: false })).toBe('fade')
    expect(chooseEntry({ reducedMotion: false, quality: 2, seenThisSession: false })).toBe('fade')
  })
})

describe('entryPose', () => {
  const kinds: EntryKind[] = ['full', 'short']

  it('keeps the door closed and the visitor in front of it as long as only the outside is drawn', () => {
    for (const kind of kinds) {
      for (let t = 0; t <= ENTRY_DURATION[kind]; t += 0.05) {
        const pose = entryPose(kind, t)
        if (beforeDoorOpens(kind, t)) {
          expect(pose.door).toBeCloseTo(0)
          expect(pose.z).toBeGreaterThan(ENTRANCE_DEPTH)
        }
        if (pose.door < 0) expect(beforeDoorOpens(kind, t)).toBe(false)
      }
    }
  })

  it('ends inside, looking down the corridor, with the door closed', () => {
    for (const kind of kinds) {
      const end = entryPose(kind, ENTRY_DURATION[kind])
      expect(end.x).toBeCloseTo(ENTRY_END.x)
      expect(end.y).toBeCloseTo(ENTRY_END.y)
      expect(end.z).toBeCloseTo(ENTRY_END.z)
      expect(end.yaw).toBeCloseTo(ENTRY_END.yaw)
      expect(end.pitch).toBeCloseTo(ENTRY_END.pitch)
      expect(end.door).toBeCloseTo(0)
    }
  })

  it('starts outside, high above the chalet for the full flight', () => {
    expect(entryPose('full', 0).z).toBeGreaterThan(ENTRANCE_DEPTH + 20)
    expect(entryPose('full', 0).y).toBeGreaterThan(8)
    expect(entryPose('short', 0).z).toBeGreaterThan(ENTRANCE_DEPTH + 1)
  })

  it('moves smoothly, without jumps', () => {
    for (const kind of kinds) {
      let last = entryPose(kind, 0)
      for (let t = 0.02; t <= ENTRY_DURATION[kind]; t += 0.02) {
        const pose = entryPose(kind, t)
        expect(Math.hypot(pose.x - last.x, pose.y - last.y, pose.z - last.z)).toBeLessThan(0.6)
        expect(Math.abs(Math.sin(pose.yaw - last.yaw))).toBeLessThan(0.08)
        last = pose
      }
    }
  })

  it('only passes the doorway while the door is open, and the door never swings into the visitor', () => {
    for (const kind of kinds) {
      for (let t = 0; t <= ENTRY_DURATION[kind]; t += 0.01) {
        const pose = entryPose(kind, t)
        if (pose.z < ENTRANCE_DEPTH + 0.4 && pose.z > ENTRANCE_DEPTH - 0.2) {
          expect(pose.door).toBeLessThan(DOOR_OPEN * 0.9)
          expect(Math.abs(pose.x - DOORWAY.x)).toBeLessThan(DOORWAY.width / 2 - 0.2)
          expect(pose.y).toBeLessThan(DOORWAY.height)
        }
        const fromHinge = Math.hypot(pose.x - DOOR_HINGE.x, pose.z - DOOR_HINGE.z)
        if (pose.z < ENTRANCE_DEPTH && pose.door > DOOR_OPEN * 0.95) expect(fromHinge).toBeGreaterThan(DOORWAY.width + 0.15)
      }
    }
  })
})
