import * as THREE from 'three'
import { BOOK_UV } from './textures'

/**
 * A book's box, drawn in one go with one material: its texture (see bookTexture) holds the spine, the
 * cover colour and the page colour, and each face takes its part of it. The faces stay sorted by
 * part: covers, pages, spine.
 */
export function bookGeometry(width: number, height: number, depth: number): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth)
  const index = geometry.getIndex()!
  const face = (i: number) => Array.from(index.array.slice(i * 6, i * 6 + 6))
  // Box faces in three.js order: +x, -x, +y, -y, +z, -z. Covers are +x, -x and -z, pages +y and -y, the spine +z.
  geometry.setIndex([...face(0), ...face(1), ...face(5), ...face(2), ...face(3), ...face(4)])
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
  // Four corners per face; covers and pages take one solid colour from the middle of their strip.
  for (const f of [0, 1, 5]) for (let k = 0; k < 4; k += 1) uv.setXY(f * 4 + k, BOOK_UV.cover, 0.5)
  for (const f of [2, 3]) for (let k = 0; k < 4; k += 1) uv.setXY(f * 4 + k, BOOK_UV.pages, 0.5)
  for (let k = 0; k < 4; k += 1) uv.setX(16 + k, uv.getX(16 + k) * BOOK_UV.spineEnd)
  geometry.clearGroups()
  // One group, so the renderer takes the material list as one material.
  geometry.addGroup(0, 36, 0)
  return geometry
}
