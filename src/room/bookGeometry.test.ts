import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { bookGeometry } from './bookGeometry'
import { BOOK_UV } from './textures'

describe('bookGeometry', () => {
  it('draws a book in one go', () => {
    const geometry = bookGeometry(0.03, 0.2, 0.14)
    expect(geometry.groups).toEqual([{ start: 0, count: 36, materialIndex: 0 }])
  })

  it('gives covers, pages and spine their own part of the texture', () => {
    const geometry = bookGeometry(0.03, 0.2, 0.14)
    const index = Array.from(geometry.getIndex()!.array)
    const uv = geometry.getAttribute('uv')
    const us = (from: number, to: number) => new Set(index.slice(from, to).map((i) => uv.getX(i)))
    expect(us(0, 18)).toEqual(new Set([BOOK_UV.cover]))
    expect(us(18, 30)).toEqual(new Set([BOOK_UV.pages]))
    expect(us(30, 36)).toEqual(new Set([0, BOOK_UV.spineEnd]))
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
