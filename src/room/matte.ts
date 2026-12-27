import * as THREE from 'three'

/*
 * The room's soft, matte material style. The furniture is described with physical materials; on screen they
 * become plain diffuse ones, which look calm and cost phones far less per pixel.
 */

const cache = new WeakMap<THREE.Material, THREE.MeshLambertMaterial>()

/** Matte variant of a physical material, keeping colour, texture and glow. */
function toMatte(material: THREE.Material): THREE.Material {
  if (!(material instanceof THREE.MeshStandardMaterial)) return material
  let matte = cache.get(material)
  if (!matte) {
    matte = new THREE.MeshLambertMaterial({
      color: material.color,
      map: material.map,
      emissive: material.emissive,
      emissiveIntensity: material.emissiveIntensity,
      side: material.side,
      transparent: material.transparent,
      opacity: material.opacity,
      depthWrite: material.depthWrite,
      fog: material.fog,
    })
    cache.set(material, matte)
  }
  return matte
}

/** Changes colour and texture of a material that may already be on screen, in both its styles. A replaced texture is freed. */
export function restyle(material: THREE.MeshStandardMaterial, look: { color: THREE.ColorRepresentation; map?: THREE.Texture | null; bumpMap?: THREE.Texture | null }): void {
  const { color, map = null, bumpMap = null } = look
  if (material.map !== map) material.map?.dispose()
  if (material.bumpMap !== bumpMap) material.bumpMap?.dispose()
  material.bumpMap = bumpMap
  for (const m of [material, cache.get(material)]) {
    if (!m) continue
    m.color.set(color)
    m.map = map
    m.needsUpdate = true
  }
}

/** Drops the matte variant of a material that changes or goes away. */
export function forgetMatte(material: THREE.Material): void {
  cache.get(material)?.dispose()
  cache.delete(material)
}

/** Gives every mesh below root the matte style. The physical materials stay the source of truth. */
export function applyMatte(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.keep) return
    if (!o.userData.std) o.userData.std = o.material
    applyMatteTo(o)
  })
}

export function applyMatteTo(mesh: THREE.Mesh): void {
  const std = mesh.userData.std as THREE.Material | THREE.Material[]
  mesh.material = Array.isArray(std) ? std.map(toMatte) : toMatte(std)
}
