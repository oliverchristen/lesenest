import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { ShadowCache } from './shadowCache'

function room() {
  const scene = new THREE.Scene()
  const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
  box.castShadow = true
  const flat = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial())
  scene.add(box, flat)
  scene.updateMatrixWorld()
  return { scene, box, flat }
}

describe('ShadowCache', () => {
  it('draws the shadows once, then not again while nothing moves', () => {
    const { scene } = room()
    const cache = new ShadowCache()
    expect(cache.check(scene)).toBe(true)
    expect(cache.check(scene)).toBe(false)
  })

  it('ignores objects that cast no shadow', () => {
    const { scene, flat } = room()
    const cache = new ShadowCache()
    cache.check(scene)
    flat.position.x = 2
    scene.updateMatrixWorld()
    expect(cache.check(scene)).toBe(false)
  })

  it('draws again when a caster moves, appears or disappears', () => {
    const { scene, box } = room()
    const cache = new ShadowCache()
    cache.check(scene)
    box.position.x = 0.5
    scene.updateMatrixWorld()
    expect(cache.check(scene)).toBe(true)
    box.visible = false
    expect(cache.check(scene)).toBe(true)
    box.visible = true
    expect(cache.check(scene)).toBe(true)
    expect(cache.check(scene)).toBe(false)
  })

  it('lets tiny movements add up until they count', () => {
    const { scene, box } = room()
    const cache = new ShadowCache()
    cache.check(scene)
    let redrawn = 0
    for (let i = 0; i < 10; i += 1) {
      box.position.x += 0.001
      scene.updateMatrixWorld()
      if (cache.check(scene)) redrawn += 1
    }
    expect(redrawn).toBe(2)
  })

  it('draws again when asked to', () => {
    const { scene } = room()
    const cache = new ShadowCache()
    cache.check(scene)
    cache.invalidate()
    expect(cache.check(scene)).toBe(true)
  })
})
