import * as THREE from 'three'

/**
 * A book's box with its faces sorted by material: covers, pages, spine. A plain box draws each of its
 * six faces separately; this draws three times per book, which matters with hundreds of books.
 */
export function bookGeometry(width: number, height: number, depth: number): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth)
  const index = geometry.getIndex()!
  const face = (i: number) => Array.from(index.array.slice(i * 6, i * 6 + 6))
  // Box faces in three.js order: +x, -x, +y, -y, +z, -z. Covers are +x, -x and -z, pages +y and -y, the spine +z.
  geometry.setIndex([...face(0), ...face(1), ...face(5), ...face(2), ...face(3), ...face(4)])
  geometry.clearGroups()
  geometry.addGroup(0, 18, 0)
  geometry.addGroup(18, 12, 1)
  geometry.addGroup(30, 6, 2)
  return geometry
}
