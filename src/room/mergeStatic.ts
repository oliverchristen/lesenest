import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Joins the meshes below root that never move on their own into one mesh per material.
 *
 * The room is built from about a thousand small parts (planks, beams, bricks, legs), and the GPU is
 * asked to draw each one separately: a draw call per part and per pass (picture, comic contours,
 * shadows). Joined, the parts of one material cost a single draw call. Materials stay shared, so
 * changing a material (the sky's colour, the embers' glow) still works.
 *
 * Left alone, with everything below them:
 * - objects in `live` (moved, shown, hidden or tapped by the scene),
 * - hidden objects (they may be shown later),
 * - meshes that carry children, other user data than `keep`, several materials, or a transparent material
 *   (transparent things are drawn back to front, object by object).
 *
 * Many parts were built with a material of their own that looks exactly like others. Those are joined
 * too, under the first one's material, except the materials in `changing`, which the scene alters later.
 *
 * Call it before the first frame and before the theme swaps materials.
 */
export function mergeStatic(root: THREE.Object3D, live: Set<THREE.Object3D>, changing: Set<THREE.Material> = new Set()): number {
  root.updateMatrixWorld(true)
  const toRoot = root.matrixWorld.clone().invert()
  const groups = new Map<string, Piece[]>()
  const joinedMeshes = new Set<THREE.Mesh>()

  const visit = (object: THREE.Object3D) => {
    for (const child of object.children) {
      if (live.has(child) || !child.visible) continue
      if (isJoinable(child)) {
        for (const piece of pieces(child)) {
          const key = joinKey(child, piece, changing)
          const list = groups.get(key)
          if (list) list.push(piece)
          else groups.set(key, [piece])
        }
      } else {
        visit(child)
      }
    }
  }
  visit(root)

  // A mesh with several materials is taken apart only when each of its pieces finds a partner;
  // otherwise it would cost more draw calls than before.
  const lonely = new Set<THREE.Mesh>()
  const usableIn = (list: Piece[]) => list.filter((piece) => !lonely.has(piece.mesh) || !Array.isArray(piece.mesh.material))
  for (let changed = true; changed;) {
    changed = false
    for (const list of groups.values()) {
      if (usableIn(list).length >= 2) continue
      for (const piece of list) {
        if (!lonely.has(piece.mesh)) {
          lonely.add(piece.mesh)
          if (Array.isArray(piece.mesh.material)) changed = true
        }
      }
    }
  }

  let joined = 0
  for (const list of groups.values()) {
    const usable = usableIn(list)
    if (usable.length < 2) continue
    const geometries = usable.map((piece) => placed(piece, toRoot))
    const geometry = mergeGeometries(geometries)
    for (const g of geometries) g.dispose()
    if (!geometry) continue
    const first = usable[0].mesh
    const merged = new THREE.Mesh(geometry, usable[0].material)
    merged.name = 'merged'
    merged.castShadow = first.castShadow
    merged.receiveShadow = first.receiveShadow
    merged.renderOrder = first.renderOrder
    merged.layers.mask = first.layers.mask
    if (first.userData.keep) merged.userData.keep = true
    root.add(merged)
    for (const piece of usable) joinedMeshes.add(piece.mesh)
  }
  for (const mesh of joinedMeshes) {
    mesh.removeFromParent()
    joined += 1
  }
  return joined
}

/** One material's share of a mesh: the whole mesh, or one of its geometry groups. */
interface Piece {
  mesh: THREE.Mesh
  material: THREE.Material
  /** Range of the index (or of the vertices, without an index); null for the whole geometry. */
  range: { start: number; count: number } | null
}

function pieces(mesh: THREE.Mesh): Piece[] {
  if (!Array.isArray(mesh.material)) return [{ mesh, material: mesh.material, range: null }]
  const materials = mesh.material
  const total = mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count
  return mesh.geometry.groups
    .filter((group) => materials[group.materialIndex ?? 0])
    .map((group) => ({ mesh, material: materials[group.materialIndex ?? 0], range: { start: group.start, count: Math.min(group.count, total - group.start) } }))
}

function isJoinable(object: THREE.Object3D): object is THREE.Mesh {
  if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh || object instanceof THREE.SkinnedMesh) return false
  if (object.children.length) return false
  const materials = Array.isArray(object.material) ? object.material : [object.material]
  if (materials.some((m) => m.transparent)) return false
  if (Array.isArray(object.material) && !object.geometry.groups.length) return false
  if (Object.keys(object.userData).some((key) => key !== 'keep')) return false
  return Object.keys(object.geometry.morphAttributes).length === 0
}

function joinKey(mesh: THREE.Mesh, piece: Piece, changing: Set<THREE.Material>): string {
  const g = mesh.geometry
  const material = piece.material
  const attributes = Object.keys(g.attributes).sort().map((name) => `${name}${g.attributes[name].itemSize}`).join(',')
  return [
    changing.has(material) ? material.uuid : looks(material),
    mesh.userData.keep ? 'keep' : '',
    mesh.castShadow, mesh.receiveShadow, mesh.renderOrder, mesh.layers.mask,
    attributes,
    g.index ? 'indexed' : 'flat',
  ].join('|')
}

const looksCache = new WeakMap<THREE.Material, string>()
const IDENTITY = new Set(['uuid', 'id', 'name', 'version', 'userData', '_listeners'])

/** Everything that decides how a material looks, as text: two materials with the same text look the same. */
export function looks(material: THREE.Material): string {
  let text = looksCache.get(material)
  if (text !== undefined) return text
  const parts: string[] = [material.type]
  for (const [key, value] of Object.entries(material)) {
    if (IDENTITY.has(key) || typeof value === 'function') continue
    if (value === null || ['string', 'number', 'boolean', 'undefined'].includes(typeof value)) parts.push(`${key}=${String(value)}`)
    else if (value instanceof THREE.Color) parts.push(`${key}=${value.getHexString()}`)
    else if (value instanceof THREE.Texture) parts.push(`${key}=${value.uuid}`)
    else if (value instanceof THREE.Vector2 || value instanceof THREE.Euler) parts.push(`${key}=${value.toArray().join(',')}`)
    else if (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype) parts.push(`${key}=${JSON.stringify(value)}`)
    // Anything else: only the very same material counts as alike.
    else parts.push(`${key}=${material.uuid}`)
  }
  parts.push(`userData=${JSON.stringify(material.userData)}`)
  text = parts.join(';')
  looksCache.set(material, text)
  return text
}

/** A copy of the mesh's geometry, moved to where the mesh stands below root, without groups. */
function placed({ mesh, range }: Piece, toRoot: THREE.Matrix4): THREE.BufferGeometry {
  const matrix = toRoot.clone().multiply(mesh.matrixWorld)
  const geometry = range ? slice(mesh.geometry, range) : mesh.geometry.clone()
  geometry.clearGroups()
  geometry.applyMatrix4(matrix)
  // A mirrored part turns its triangles inside out; flip them back so the front faces stay in front.
  if (matrix.determinant() < 0) flipTriangles(geometry)
  return geometry
}

/** The part of a geometry that one of its groups covers, as a geometry of its own. */
function slice(source: THREE.BufferGeometry, { start, count }: { start: number; count: number }): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  if (source.index) {
    for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute.clone())
    geometry.setIndex(Array.from(source.index.array.slice(start, start + count)))
    return geometry
  }
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const size = attribute.itemSize
    const Array_ = attribute.array.constructor as new (values: ArrayLike<number>) => THREE.TypedArray
    geometry.setAttribute(name, new THREE.BufferAttribute(new Array_(attribute.array.slice(start * size, (start + count) * size)), size, attribute.normalized))
  }
  return geometry
}

function flipTriangles(geometry: THREE.BufferGeometry): void {
  const index = geometry.index
  if (index) {
    for (let i = 0; i + 2 < index.count; i += 3) {
      const b = index.getX(i + 1)
      index.setX(i + 1, index.getX(i + 2))
      index.setX(i + 2, b)
    }
    return
  }
  for (const attribute of Object.values(geometry.attributes)) {
    for (let i = 0; i + 2 < attribute.count; i += 3) {
      for (let k = 0; k < attribute.itemSize; k += 1) {
        const b = attribute.getComponent(i + 1, k)
        attribute.setComponent(i + 1, k, attribute.getComponent(i + 2, k))
        attribute.setComponent(i + 2, k, b)
      }
    }
  }
}
