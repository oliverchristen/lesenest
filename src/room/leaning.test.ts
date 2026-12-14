import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { shelfToWorld } from './layout'
import { leaningPose, leaningQuaternion } from './leaning'

describe('the suggested book leaning in the empty shelf', () => {
  for (const wall of ['left', 'right'] as const) {
    it(`rests its top against the side panel on the ${wall} wall`, () => {
      const slot = { wall, x: wall === 'left' ? -1.5 : 1.5, z: -5 }
      const rotY = wall === 'left' ? Math.PI / 2 : -Math.PI / 2
      const a = shelfToWorld(slot, 0, 0)
      const b = shelfToWorld(slot, 1, 0)
      const towardsPanel = new THREE.Vector3(b.x - a.x, 0, b.z - a.z)
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(leaningQuaternion(rotY, 0.2))
      expect(up.dot(towardsPanel)).toBeCloseTo(Math.sin(0.2))
      // The pose puts the book's centre before the panel, so the top touches it.
      expect(leaningPose(0.3, 0.035, 0.3, 0.2).x).toBeLessThan(0.3)
    })
  }
})
