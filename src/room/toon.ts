import * as THREE from 'three'
import type { RoomTheme } from './themes'

/*
 * The comic material style. Kept apart from themes.ts so the theme list can be read without
 * pulling three.js into the app's first download; only the lazily loaded room uses this.
 */

let gradient: THREE.DataTexture | null = null
function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient
  gradient = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat)
  gradient.minFilter = THREE.NearestFilter
  gradient.magFilter = THREE.NearestFilter
  gradient.needsUpdate = true
  return gradient
}

const toonCache = new WeakMap<THREE.Material, THREE.MeshToonMaterial>()

/** Comic variant of a realistic material, keeping colour, texture and glow. */
export function toToon(material: THREE.Material): THREE.Material {
  if (!(material instanceof THREE.MeshStandardMaterial)) return material
  let toon = toonCache.get(material)
  if (!toon) {
    toon = new THREE.MeshToonMaterial({
      color: material.color,
      map: material.map,
      emissive: material.emissive,
      emissiveIntensity: material.emissiveIntensity,
      side: material.side,
      transparent: material.transparent,
      opacity: material.opacity,
      fog: material.fog,
      gradientMap: toonGradient(),
    })
    toon.userData.outlineParameters = material.userData.outlineParameters
    toonCache.set(material, toon)
  }
  return toon
}

export function forgetToon(material: THREE.Material): void {
  toonCache.get(material)?.dispose()
  toonCache.delete(material)
}

type Materials = THREE.Material | THREE.Material[]

/** Swaps every mesh below root to the theme's material style. Realistic materials stay the source of truth. */
export function applyTheme(root: THREE.Object3D, theme: RoomTheme): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.keep) return
    if (!o.userData.std) o.userData.std = o.material
    applyMaterials(o, theme)
  })
}

export function applyMaterials(mesh: THREE.Mesh, theme: RoomTheme): void {
  const std = mesh.userData.std as Materials
  mesh.material = theme.toon ? (Array.isArray(std) ? std.map(toToon) : toToon(std)) : std
}
