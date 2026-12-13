import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { bookGeometry } from './bookGeometry'

describe('bookGeometry', () => {
  it('draws a book in three parts: covers, pages and spine', () => {
    const geometry = bookGeometry(0.03, 0.2, 0.14)
    expect(geometry.groups).toEqual([
      { start: 0, count: 18, materialIndex: 0 },
      { start: 18, count: 12, materialIndex: 1 },
      { start: 30, count: 6, materialIndex: 2 },
    ])
  })

  it('keeps every face of the plain box, with the spine on +z', () => {
    const plain = new THREE.BoxGeometry(0.03, 0.2, 0.14)
    const sorted = bookGeometry(0.03, 0.2, 0.14)
    const plainIndex = Array.from(plain.getIndex()!.array)
    const sortedIndex = Array.from(sorted.getIndex()!.array)
    expect([...sortedIndex].sort((a, b) => a - b)).toEqual([...plainIndex].sort((a, b) => a - b))
    // The spine's triangles all face +z.
    const normals = sorted.getAttribute('normal')
    for (const i of sortedIndex.slice(30)) expect(normals.getZ(i)).toBe(1)
  })
})
