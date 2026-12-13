import * as THREE from 'three'
import { DOORWAY, PORCH } from './entry'
import { ENTRANCE_DEPTH, ENTRANCE_WIDTH, WINDOW } from './layout'
import { daySky, firGeometry, mountainTexture, nightSky, snowTexture } from './outdoor'
import { chaletBoards, flakeTexture, random, softGlow, stackedStone, woodGrain } from './textures'

/**
 * The library seen from outside: a snowy chalet with a porch, warm windows and smoke from the chimney,
 * among firs under the sky of the chosen weather. It only exists while the visitor flies in at the start.
 * Everything is built around the room: the room's back wall with its door is the inside of the front.
 */

/** Outside of the front wall, just behind the room's back wall. */
const FRONT = ENTRANCE_DEPTH + 0.2
const FACADE_DEPTH = 0.15
const HALF = ENTRANCE_WIDTH / 2 + 0.55
const GROUND = PORCH.ground
const EAVE = 3.75
const RIDGE = 6.2
/** How far the house reaches back; the corridor inside goes on, but nobody sees that from outside. */
const LENGTH = 24
const OVERHANG = 0.7
const SLOPE = (RIDGE - EAVE) / HALF
const ROOF_REACH = HALF + 0.65

export interface Exterior {
  group: THREE.Group
  setWeather(weather: string): void
  update(dt: number, time: number): void
  dispose(): void
}

function standard(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ ...params, fog: false })
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z)
  m.receiveShadow = true
  return m
}

function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z)
}

/** Texture coordinates in metres, so tiling textures keep their real size on any plane. */
function metres(geometry: THREE.PlaneGeometry): THREE.PlaneGeometry {
  const { width, height } = geometry.parameters
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * width, uv.getY(i) * height)
  return geometry
}

export function buildExterior(door: THREE.Group): Exterior {
  const group = new THREE.Group()
  const boards = chaletBoards(33)
  const wallMat = standard({ map: boards.map, bumpMap: boards.bump, bumpScale: 1.6, roughness: 0.85, color: '#c9a27c' })
  const darkWood = standard({ map: woodGrain([92, 60, 38], false, 71), roughness: 0.8 })
  const deckWood = standard({ map: woodGrain([150, 108, 70], true, 72), roughness: 0.8 })
  const snowMat = standard({ color: '#eef3fb', roughness: 0.75 })
  const stone = stackedStone(43)
  const stoneMat = standard({ map: stone.map, bumpMap: stone.bump, bumpScale: 1.2, roughness: 0.95 })
  const glow = new THREE.MeshBasicMaterial({ color: '#ffc067', fog: false })
  const shutterMat = standard({ color: '#8a3b2e', roughness: 0.7 })

  // Front: a gable with the doorway cut out, on a low stone base.
  const shape = new THREE.Shape()
  shape.moveTo(-HALF, GROUND)
  shape.lineTo(HALF, GROUND)
  shape.lineTo(HALF, EAVE)
  shape.lineTo(0, RIDGE)
  shape.lineTo(-HALF, EAVE)
  shape.closePath()
  const hole = new THREE.Path()
  const dx0 = DOORWAY.x - DOORWAY.width / 2, dx1 = DOORWAY.x + DOORWAY.width / 2
  hole.moveTo(dx0, 0)
  hole.lineTo(dx0, DOORWAY.height)
  hole.lineTo(dx1, DOORWAY.height)
  hole.lineTo(dx1, 0)
  hole.closePath()
  shape.holes.push(hole)
  const facade = mesh(new THREE.ExtrudeGeometry(shape, { depth: FACADE_DEPTH, bevelEnabled: false }), wallMat, 0, 0, FRONT)
  group.add(facade)
  group.add(box(HALF * 2 + 0.1, 0.6, 0.1, stoneMat, 0, GROUND + 0.3, FRONT + FACADE_DEPTH + 0.05))

  // Long sides and the back, as single faces looking outwards: seen from inside the room they vanish.
  const back = FRONT - LENGTH
  // The outline pass draws back faces, which would show from inside; these faces get none.
  const outerMat = wallMat.clone()
  outerMat.userData.outlineParameters = { visible: false }
  const sideGeometry = metres(new THREE.PlaneGeometry(LENGTH, EAVE - GROUND))
  for (const side of [-1, 1]) {
    const wall = mesh(sideGeometry, outerMat, side * HALF, (EAVE + GROUND) / 2, FRONT - LENGTH / 2)
    wall.rotation.y = side * Math.PI / 2
    group.add(wall)
  }
  const backShape = new THREE.Shape()
  backShape.moveTo(-HALF, GROUND)
  backShape.lineTo(HALF, GROUND)
  backShape.lineTo(HALF, EAVE)
  backShape.lineTo(0, RIDGE)
  backShape.lineTo(-HALF, EAVE)
  backShape.closePath()
  const backWall = mesh(new THREE.ShapeGeometry(backShape), outerMat, 0, 0, back)
  backWall.rotation.y = Math.PI
  group.add(backWall)

  // A warm window on the window side, where the cat sits inside.
  const sideWindow = mesh(new THREE.PlaneGeometry(WINDOW.width, WINDOW.top - WINDOW.bottom), glow, HALF + 0.01, (WINDOW.top + WINDOW.bottom) / 2, WINDOW.z)
  sideWindow.rotation.y = Math.PI / 2
  group.add(sideWindow)

  // Roof: two snowy slopes reaching past the walls, a chimney above the fireplace.
  const slopeLength = Math.hypot(ROOF_REACH, ROOF_REACH * SLOPE)
  const angle = Math.atan(SLOPE)
  const roofDepth = LENGTH + OVERHANG * 2
  const roofZ = FRONT + FACADE_DEPTH + OVERHANG - roofDepth / 2
  for (const side of [-1, 1]) {
    const slope = new THREE.Group()
    slope.position.set(0, RIDGE + 0.1, roofZ)
    slope.rotation.z = -side * angle
    slope.add(box(slopeLength, 0.2, roofDepth, darkWood, side * slopeLength / 2, 0, 0))
    slope.add(box(slopeLength + 0.08, 0.16, roofDepth + 0.08, snowMat, side * slopeLength / 2, 0.17, 0))
    // Icicles along the eave.
    const rnd = random(side > 0 ? 5 : 6)
    for (let z = FRONT + FACADE_DEPTH + OVERHANG - 0.3; z > FRONT - 4; z -= 0.45) {
      const length = 0.12 + rnd() * 0.3
      const icicle = mesh(new THREE.ConeGeometry(0.035, length, 6), snowMat, side * (slopeLength - 0.05), -0.1 - length / 2, z - roofZ)
      icicle.rotation.x = Math.PI
      slope.add(icicle)
    }
    group.add(slope)
  }
  // Barge boards along the front of the roof.
  for (const side of [-1, 1]) {
    const barge = box(slopeLength, 0.26, 0.1, darkWood, side * slopeLength / 2 * Math.cos(angle), RIDGE + 0.05 - slopeLength / 2 * Math.sin(angle), FRONT + FACADE_DEPTH + OVERHANG + 0.05)
    barge.rotation.z = -side * angle
    group.add(barge)
  }
  const chimneyX = -1.9
  const chimneyBase = RIDGE - SLOPE * Math.abs(chimneyX)
  group.add(box(0.7, RIDGE + 0.9 - chimneyBase, 0.7, stoneMat, chimneyX, (RIDGE + 0.9 + chimneyBase) / 2, FRONT - 2.4))
  group.add(box(0.82, 0.12, 0.82, snowMat, chimneyX, RIDGE + 0.96, FRONT - 2.4))
  const smokeTexture = softGlow()
  const smoke: THREE.Sprite[] = []
  for (let i = 0; i < 7; i += 1) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTexture, color: '#cfd4dc', transparent: true, depthWrite: false, fog: false }))
    puff.userData.phase = i / 7
    smoke.push(puff)
    group.add(puff)
  }

  // Door frame, a knocker-style knob on the outside of the door, windows with shutters.
  const frameZ = FRONT + FACADE_DEPTH + 0.03
  group.add(box(0.12, DOORWAY.height + 0.12, 0.06, darkWood, dx0 - 0.06, DOORWAY.height / 2 + 0.03, frameZ))
  group.add(box(0.12, DOORWAY.height + 0.12, 0.06, darkWood, dx1 + 0.06, DOORWAY.height / 2 + 0.03, frameZ))
  group.add(box(DOORWAY.width + 0.36, 0.14, 0.08, darkWood, DOORWAY.x, DOORWAY.height + 0.08, frameZ))
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), standard({ color: '#c49a4a', metalness: 0.85, roughness: 0.35 }))
  knob.position.set(-DOORWAY.width + 0.1, 1.05, 0.05)
  door.add(knob)

  const windows: [number, number, number, number][] = [[-2.15, 1.55, 0.95, 1.1], [2.35, 1.55, 0.95, 1.1], [0, 4.55, 0.75, 0.75]]
  const muntin = standard({ color: '#efe6d6', roughness: 0.5 })
  for (const [x, y, w, h] of windows) {
    const z = FRONT + FACADE_DEPTH + 0.01
    group.add(mesh(new THREE.PlaneGeometry(w, h), glow, x, y, z))
    group.add(box(w + 0.12, 0.08, 0.06, muntin, x, y + h / 2 + 0.02, z + 0.02))
    group.add(box(w + 0.12, 0.08, 0.06, muntin, x, y - h / 2 - 0.02, z + 0.02))
    group.add(box(0.06, h, 0.06, muntin, x - w / 2 - 0.02, y, z + 0.02))
    group.add(box(0.06, h, 0.06, muntin, x + w / 2 + 0.02, y, z + 0.02))
    group.add(box(0.04, h, 0.04, muntin, x, y, z + 0.02))
    group.add(box(w, 0.04, 0.04, muntin, x, y, z + 0.02))
    if (y < 3) {
      for (const side of [-1, 1]) group.add(box(w * 0.48, h + 0.08, 0.05, shutterMat, x + side * (w * 0.74 + 0.04), y, z + 0.03))
      // Flower box under the window, snowed over.
      group.add(box(w + 0.1, 0.18, 0.22, darkWood, x, y - h / 2 - 0.16, z + 0.11))
      group.add(box(w + 0.14, 0.07, 0.26, snowMat, x, y - h / 2 - 0.04, z + 0.11))
    }
  }

  // Porch at floor height with steps down to the snow, a small roof on two posts and a lantern.
  const porchFront = ENTRANCE_DEPTH + PORCH.depth
  const porchBack = FRONT + FACADE_DEPTH
  const porchWidth = 3.2
  group.add(box(porchWidth, -GROUND, porchFront - porchBack, stoneMat, DOORWAY.x, GROUND / 2 - 0.04, (porchFront + porchBack) / 2))
  group.add(box(porchWidth + 0.06, 0.08, porchFront - porchBack + 0.04, deckWood, DOORWAY.x, -0.04, (porchFront + porchBack) / 2))
  for (let i = 1; i <= PORCH.steps; i += 1) {
    const top = (GROUND * i) / (PORCH.steps + 1)
    const z = porchFront + (i - 0.5) * PORCH.stepDepth
    group.add(box(porchWidth - 0.6, top - GROUND, PORCH.stepDepth, stoneMat, DOORWAY.x, (top + GROUND) / 2, z))
    group.add(box(porchWidth - 0.56, 0.05, PORCH.stepDepth + 0.02, snowMat, DOORWAY.x, top + 0.005, z))
  }
  const postZ = porchFront - 0.15
  for (const side of [-1, 1]) group.add(box(0.14, 2.7, 0.14, darkWood, DOORWAY.x + side * (porchWidth / 2 - 0.12), 1.35, postZ))
  group.add(box(porchWidth + 0.1, 0.16, 0.16, darkWood, DOORWAY.x, 2.72, postZ))
  const canopy = new THREE.Group()
  canopy.position.set(DOORWAY.x, 2.85, (porchBack + porchFront) / 2 + 0.1)
  canopy.rotation.x = 0.22
  canopy.add(box(porchWidth + 0.5, 0.1, porchFront - porchBack + 0.6, darkWood))
  canopy.add(box(porchWidth + 0.56, 0.12, porchFront - porchBack + 0.66, snowMat, 0, 0.11, 0))
  group.add(canopy)

  const lanternX = DOORWAY.x - DOORWAY.width / 2 - 0.42
  const lantern = new THREE.Group()
  lantern.position.set(lanternX, 2.0, FRONT + FACADE_DEPTH + 0.16)
  lantern.add(box(0.05, 0.05, 0.2, darkWood, 0, 0.18, -0.08))
  lantern.add(box(0.2, 0.04, 0.2, darkWood, 0, 0.14, 0))
  lantern.add(box(0.15, 0.24, 0.15, glow))
  lantern.add(box(0.2, 0.04, 0.2, darkWood, 0, -0.14, 0))
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow(), transparent: true, depthWrite: false, fog: false, opacity: 0.8 }))
  halo.scale.set(1.1, 1.1, 1)
  lantern.add(halo)
  group.add(lantern)
  const lanternLight = new THREE.PointLight('#ffb35c', 9, 9, 2)
  lanternLight.position.set(lanternX, 2.0, FRONT + 0.6)
  group.add(lanternLight)
  // A soft light from the open door, so the doorway glows like the windows.
  const doorLight = new THREE.PointLight('#ffb35c', 0, 5, 2)
  doorLight.position.set(DOORWAY.x, 1.2, FRONT + 0.5)
  group.add(doorLight)

  // Snowy ground all around, a woodpile by the wall.
  const snow = snowTexture()
  for (const t of [snow.map, snow.bump]) t.repeat.set(70, 70)
  const ground = mesh(new THREE.CircleGeometry(170, 64), standard({ map: snow.map, bumpMap: snow.bump, bumpScale: 0.4, roughness: 0.85 }), 0, GROUND - 0.02, 0)
  ground.rotation.x = -Math.PI / 2
  group.add(ground)
  const logMat = standard({ map: woodGrain([120, 84, 56], true, 74), roughness: 0.9 })
  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < 6 - row; i += 1) {
      const log = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 10), logMat, -HALF + 0.75 + i * 0.23 + row * 0.115, GROUND + 0.11 + row * 0.2, FRONT + FACADE_DEPTH + 0.5)
      log.rotation.x = Math.PI / 2
      group.add(log)
    }
  }
  group.add(box(1.5, 0.1, 1.0, snowMat, -HALF + 1.32, GROUND + 0.62, FRONT + FACADE_DEPTH + 0.5))

  // Firs around the house, leaving a clearing in front and the side the window looks out on to the landscape.
  const fir = firGeometry()
  const trees = new THREE.InstancedMesh(fir, [
    standard({ color: '#3b2a1e', roughness: 1 }),
    standard({ color: '#1f3a2b', roughness: 0.95, side: THREE.DoubleSide }),
    standard({ color: '#e8eef8', roughness: 0.8, side: THREE.DoubleSide }),
  ], 90)
  const rnd = random(91)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  let placed = 0
  const place = (x: number, z: number, s: number) => {
    q.setFromAxisAngle(up, rnd() * Math.PI * 2)
    m.compose(new THREE.Vector3(x, GROUND - 0.1, z), q, new THREE.Vector3(s, s * (0.9 + rnd() * 0.3), s))
    trees.setMatrixAt(placed, m)
    placed += 1
  }
  // Two small ones beside the porch.
  place(-2.9, ENTRANCE_DEPTH + 2.6, 0.55)
  place(4.4, ENTRANCE_DEPTH + 2.2, 0.6)
  for (let i = 0; i < 600 && placed < 90; i += 1) {
    const r = 9 + rnd() ** 0.7 * 70
    const a = rnd() * Math.PI * 2
    const x = Math.sin(a) * r
    const z = FRONT - 6 + Math.cos(a) * r
    if (Math.abs(x) < HALF + 3 && z > back - 4 && z < FRONT + 6) continue
    // The way the visitor flies in.
    if (x > -6 && x < 18 && z > FRONT && z < FRONT + 45) continue
    // The landscape outside the window has its own trees.
    if (x > HALF && Math.abs(z - WINDOW.z) < 40 && x < 50) continue
    place(x, z, 0.7 + rnd() * 1.0)
  }
  trees.count = placed
  group.add(trees)

  // Mountains all around and the sky above.
  const mountainMap = mountainTexture()
  mountainMap.wrapS = THREE.RepeatWrapping
  mountainMap.repeat.set(4, 1)
  const mountainMaterial = new THREE.MeshBasicMaterial({ map: mountainMap, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })
  const mountains = mesh(new THREE.CylinderGeometry(150, 150, 46, 64, 1, true), mountainMaterial, 0, GROUND + 20, 0)
  mountains.userData.keep = true
  // Seen from inside, the outline pass would paint over them.
  mountainMaterial.userData.outlineParameters = { visible: false }
  mountains.renderOrder = -1
  group.add(mountains)
  const skyMaterial = new THREE.MeshBasicMaterial({ fog: false, side: THREE.BackSide, depthWrite: false })
  const sky = mesh(new THREE.SphereGeometry(170, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), skyMaterial, 0, GROUND - 0.5, 0)
  sky.userData.keep = true
  skyMaterial.userData.outlineParameters = { visible: false }
  sky.renderOrder = -2
  group.add(sky)

  // Moonlight (or sunlight) on the front, without shadows: it only lights the way in.
  const light = new THREE.DirectionalLight('#b4c6f0', 1.6)
  light.position.set(10, 14, FRONT + 30)
  light.target.position.set(0, 1, FRONT)
  group.add(light, light.target)

  // Falling snow or rain along the way in.
  const flakes = 900
  const box3 = { minX: -10, maxX: 16, minY: GROUND, maxY: 15, minZ: FRONT - 2, maxZ: FRONT + 34 }
  const positions = new Float32Array(flakes * 3)
  for (let i = 0; i < flakes; i += 1) {
    positions[i * 3] = box3.minX + Math.random() * (box3.maxX - box3.minX)
    positions[i * 3 + 1] = box3.minY + Math.random() * (box3.maxY - box3.minY)
    positions[i * 3 + 2] = box3.minZ + Math.random() * (box3.maxZ - box3.minZ)
  }
  const flakeGeometry = new THREE.BufferGeometry()
  flakeGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const flakeMaterial = new THREE.PointsMaterial({ size: 0.07, map: flakeTexture(), transparent: true, depthWrite: false, fog: false })
  const particles = new THREE.Points(flakeGeometry, flakeMaterial)
  group.add(particles)
  let weather = 'snow'

  return {
    group,
    setWeather(next: string) {
      weather = next
      const day = next === 'sunny'
      skyMaterial.map?.dispose()
      skyMaterial.map = day ? daySky() : nightSky(next)
      skyMaterial.needsUpdate = true
      light.color.set(day ? '#fff0d0' : '#b4c6f0')
      light.intensity = day ? 3.2 : 1.6
      lanternLight.intensity = day ? 2 : 9
      particles.visible = next === 'snow' || next === 'rain'
      flakeMaterial.size = next === 'rain' ? 0.035 : 0.07
      flakeMaterial.color.set(next === 'rain' ? '#9fb6cc' : '#ffffff')
    },
    update(dt: number, time: number) {
      // The open door lets the warm light out.
      doorLight.intensity = Math.min(1, -door.rotation.y / 1.2) * 6
      smoke.forEach((puff, i) => {
        const phase = (time * 0.16 + (puff.userData.phase as number)) % 1
        puff.position.set(chimneyX + phase * 0.9 + Math.sin(time * 0.7 + i) * 0.1, RIDGE + 1.1 + phase * 2.4, FRONT - 2.4 - phase * 0.3)
        puff.scale.setScalar(0.5 + phase * 1.6)
        puff.material.opacity = 0.5 * Math.sin(Math.PI * phase)
      })
      if (!particles.visible) return
      const speed = weather === 'rain' ? 6 : 0.7
      const p = flakeGeometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < p.count; i += 1) {
        let y = p.getY(i) - speed * dt
        let x = p.getX(i) + (weather === 'snow' ? Math.sin(time * 0.6 + i) * 0.004 : 0)
        if (y < box3.minY) { y = box3.maxY; x = box3.minX + Math.random() * (box3.maxX - box3.minX) }
        p.setXY(i, x, y)
      }
      p.needsUpdate = true
    },
    dispose() {
      door.remove(knob)
      knob.geometry.dispose()
      ;(knob.material as THREE.Material).dispose()
      const textures = new Set<THREE.Texture>()
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite)) return
        o.geometry.dispose()
        const materials = [o.userData.std ?? o.material].flat() as THREE.Material[]
        for (const material of new Set([...materials, ...[o.material].flat() as THREE.Material[]])) {
          for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
          material.dispose()
        }
      })
      for (const t of textures) t.dispose()
    },
  }
}
