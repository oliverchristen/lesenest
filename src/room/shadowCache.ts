import type * as THREE from 'three'

/** How far a shadow caster may move (in metres) before its shadow is drawn again. */
const MOVE = 0.004
/** How much a caster may turn or grow (change of a rotation or scale matrix entry; the cat breathing stays below it most of the time) before its shadow is drawn again. */
const TURN = 0.04

/**
 * Keeps the shadow maps until something that casts a shadow has really moved.
 *
 * three.js draws every shadow map again in every frame: each shadow-casting light renders the whole
 * room once more. Almost everything in the room stands still, so the maps are drawn only when a
 * caster appears, disappears or moves noticeably. Each caster is compared with where it was when the
 * shadows were last drawn, so small, slow movements (the cat breathing) add up until they count,
 * and a shadow is never more than a few millimetres off.
 */
export class ShadowCache {
  private seen = new Map<THREE.Object3D, Float32Array>()
  private force = true

  /** Draws the shadows again in the next frame, whatever moved (lights changed, maps were resized). */
  invalidate(): void {
    this.force = true
  }

  /**
   * Call once per frame before rendering, with the world matrices up to date. True when the shadow
   * maps have to be drawn again; the positions are then remembered as the new reference.
   */
  check(scene: THREE.Object3D): boolean {
    let changed = this.force
    let count = 0
    scene.traverseVisible((o) => {
      const caster = (o as THREE.Mesh).isMesh ? o.castShadow : (o as THREE.Light).isLight && o.castShadow
      if (!caster) return
      count += 1
      if (changed) return
      const before = this.seen.get(o)
      if (!before || moved(before, o.matrixWorld.elements)) changed = true
    })
    if (count !== this.seen.size) changed = true
    if (!changed) return false
    this.force = false
    this.seen.clear()
    scene.traverseVisible((o) => {
      const caster = (o as THREE.Mesh).isMesh ? o.castShadow : (o as THREE.Light).isLight && o.castShadow
      if (caster) this.seen.set(o, Float32Array.from(o.matrixWorld.elements))
    })
    return true
  }
}

function moved(before: Float32Array, now: ArrayLike<number>): boolean {
  for (let i = 0; i < 12; i += 1) {
    if (i % 4 === 3) continue
    if (Math.abs(before[i] - now[i]) > TURN) return true
  }
  return Math.abs(before[12] - now[12]) > MOVE || Math.abs(before[13] - now[13]) > MOVE || Math.abs(before[14] - now[14]) > MOVE
}
