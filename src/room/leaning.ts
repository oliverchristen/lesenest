import * as THREE from 'three'

/**
 * Centre of a book that stands on its lower outer edge and leans with its top against a wall at x = wall,
 * tilted by `lean` radians. y is measured from the board.
 */
export function leaningPose(wall: number, thickness: number, height: number, lean: number): { x: number; y: number } {
  const foot = wall - 0.002 - height * Math.sin(lean)
  return {
    x: foot - (thickness / 2) * Math.cos(lean) + (height / 2) * Math.sin(lean),
    y: (thickness / 2) * Math.sin(lean) + (height / 2) * Math.cos(lean),
  }
}

/**
 * Turn of a book on a shelf whose top leans by `lean` radians towards the shelf's +x, where
 * {@link leaningPose} puts the wall. On both walls the book's local x runs along the shelf's own x,
 * so the book turns the same way on both.
 */
export function leaningQuaternion(rotY: number, lean: number): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, -lean, 'YXZ'))
}
