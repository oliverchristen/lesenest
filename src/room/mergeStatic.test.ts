import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { looks, mergeStatic } from './mergeStatic'

const wood = () => new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.8 })
const box = (material: THREE.Material | THREE.Material[], x = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material)
  mesh.position.x = x
  return mesh
}
const meshes = (root: THREE.Object3D) => {
  const list: THREE.Mesh[] = []
  root.traverse((o) => { if (o instanceof THREE.Mesh) list.push(o) })
  return list
}

describe('looks', () => {
  it('is the same for materials that look alike, and differs otherwise', () => {
    expect(looks(wood())).toBe(looks(wood()))
    expect(looks(wood())).not.toBe(looks(new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.5 })))
  })
})

describe('mergeStatic', () => {
  it('joins parts that look alike into one mesh, in place', () => {
    const root = new THREE.Group()
    const shelf = new THREE.Group()
    shelf.position.set(0, 2, 0)
    shelf.add(box(wood(), 1), box(wood(), -1))
    root.add(shelf, box(new THREE.MeshStandardMaterial({ color: 'red' })))
    expect(mergeStatic(root, new Set())).toBe(2)
    const merged = meshes(root).filter((m) => m.name === 'merged')
    expect(merged).toHaveLength(1)
    merged[0].geometry.computeBoundingBox()
    const bounds = merged[0].geometry.boundingBox!
    expect(bounds.min.toArray()).toEqual([-1.5, 1.5, -0.5])
    expect(bounds.max.toArray()).toEqual([1.5, 2.5, 0.5])
    expect(meshes(root)).toHaveLength(2)
  })

  it('leaves live, hidden and changing parts alone', () => {
    const root = new THREE.Group()
    const door = box(wood())
    const hidden = box(wood())
    hidden.visible = false
    const changing = wood()
    root.add(door, hidden, box(changing), box(wood()))
    expect(mergeStatic(root, new Set([door]), new Set([changing]))).toBe(0)
    expect(meshes(root)).toHaveLength(4)
  })

  it('takes a mesh with several materials apart when every piece finds a partner', () => {
    const root = new THREE.Group()
    const bark = wood()
    const cut = new THREE.MeshStandardMaterial({ color: '#d8b27a' })
    root.add(box([bark, bark, cut, cut, bark, bark], 0), box([bark, bark, cut, cut, bark, bark], 2))
    expect(mergeStatic(root, new Set())).toBe(2)
    expect(meshes(root).map((m) => m.material)).toEqual([bark, cut])
  })

  it('keeps a mirrored part facing outwards', () => {
    const root = new THREE.Group()
    const plain = box(wood())
    const mirrored = box(wood(), 3)
    mirrored.scale.x = -1
    root.add(plain, mirrored)
    mergeStatic(root, new Set())
    const [merged] = meshes(root)
    const index = merged.geometry.index!
    const position = merged.geometry.attributes.position
    const normal = merged.geometry.attributes.normal
    // Every triangle winds counter-clockwise seen from the side its normal points to.
    const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i))
      b.fromBufferAttribute(position, index.getX(i + 1))
      c.fromBufferAttribute(position, index.getX(i + 2))
      n.fromBufferAttribute(normal, index.getX(i))
      const face = b.clone().sub(a).cross(c.clone().sub(a))
      expect(face.dot(n)).toBeGreaterThan(0)
    }
  })

  it('joins only parts on the same layers and keeps them', () => {
    const root = new THREE.Group()
    const parts = [box(wood()), box(wood(), 1), box(wood(), 2), box(wood(), 3)]
    for (const part of parts.slice(2)) part.layers.enable(1)
    root.add(...parts)
    mergeStatic(root, new Set())
    expect(meshes(root).map((m) => m.layers.mask)).toEqual([1, 3])
  })
})
