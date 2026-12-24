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
