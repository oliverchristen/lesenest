import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  BOARD_THICKNESS, BOARD_Y, CEILING, CORRIDOR_END, CORRIDOR_WIDTH, CRATE, DECOR_ROWS, ENTRANCE_DEPTH, ENTRANCE_WIDTH, SHELF_DEPTH,
  BEAM_SPACING, LAMP_COUNT, LAMP_SPACING, LAMP_START, TABLE, TABLE_ROT_Y, TABLE_SPOTS, UNIT_WIDTH, WINDOW,
  decorUnit, loopStartUnits, shelfToWorld, unitsPerWall, wallX, type Layout, type Wall,
} from './layout'
import { buildOutdoor } from './outdoor'
import { genericSpine, oakParquet, plaster, random, woodGrain } from './textures'

const HALF = CORRIDOR_WIDTH / 2
/** The entrance door: hinge on the right (seen from the room), knob on the left. */
const DOOR = { width: 1.0, height: 2.15, hingeX: 0.9 }
/** Lamps near the entrance with their own shadow-casting spot lights. */
export const SPOT_LAMPS = 4
/** Moving point lights for the lamps further down. */
export const LAMP_LIGHTS = 12
/** Brightness of a lamp light at full strength. */
export const LAMP_INTENSITY = 5
const EHALF = ENTRANCE_WIDTH / 2
const shelfWoodH = woodGrain([120, 78, 48], true, 11)
const shelfWoodV = woodGrain([120, 78, 48], false, 12)
const darkWood = woodGrain([70, 44, 28], true, 13)

export const MAT = {
  board: new THREE.MeshStandardMaterial({ map: shelfWoodH, roughness: 0.62 }),
  side: new THREE.MeshStandardMaterial({ map: shelfWoodV, roughness: 0.62 }),
  back: new THREE.MeshStandardMaterial({ color: '#4a3020', roughness: 0.9 }),
  beam: new THREE.MeshStandardMaterial({ map: darkWood, roughness: 0.7 }),
  brass: new THREE.MeshStandardMaterial({ color: '#c49a4a', metalness: 0.85, roughness: 0.35 }),
  iron: new THREE.MeshStandardMaterial({ color: '#2a2420', metalness: 0.6, roughness: 0.5 }),
  pages: new THREE.MeshStandardMaterial({ color: '#efe4cc', roughness: 0.9 }),
}

function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function rounded(w: number, h: number, d: number, r: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function cylinder(rTop: number, rBottom: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0, segments = 24, open = false): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments, 1, open), material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function sphere(r: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

export interface RoomParts {
  group: THREE.Group
  floor: THREE.Mesh
  sky: THREE.Mesh
  moon: THREE.Object3D
  sun: THREE.Object3D
  /** Light falling in through the window: moonlight, or sunlight on sunny days. */
  windowLight: THREE.DirectionalLight
  cabinGlow: THREE.PointLight
  cabinWindows: THREE.MeshBasicMaterial
  cat: THREE.Group
  steam: THREE.Mesh[]
  /** The entrance door, pivoting on its hinge; its parts carry userData.door for picking. */
  door: THREE.Group
  /** Lights that move along with the camera from lamp to lamp further down the corridor. */
  lampLights: THREE.PointLight[]
  weatherBox: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
}

/** Everything that never changes: floor, ceiling, entrance, lights and furniture. */
export function buildRoom(): RoomParts {
  const group = new THREE.Group()
  const length = ENTRANCE_DEPTH - CORRIDOR_END

  // Oak parquet, planks running down the corridor.
  const oak = oakParquet()
  oak.map.repeat.set(ENTRANCE_WIDTH, length)
  oak.bump.repeat.set(ENTRANCE_WIDTH, length)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ENTRANCE_WIDTH, length),
    new THREE.MeshPhysicalMaterial({ map: oak.map, bumpMap: oak.bump, bumpScale: 1.2, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.z = (ENTRANCE_DEPTH + CORRIDOR_END) / 2
  floor.receiveShadow = true
  floor.name = 'floor'
  group.add(floor)

  // Plaster ceiling with dark beams.
  const plasterMap = plaster()
  // One tile per beam spacing, so the ceiling repeats with the corridor.
  plasterMap.repeat.set(2, length / BEAM_SPACING)
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ENTRANCE_WIDTH, length), new THREE.MeshStandardMaterial({ map: plasterMap, roughness: 0.95 }))
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(0, CEILING, floor.position.z)
  ceiling.receiveShadow = true
  group.add(ceiling)
  for (let z = ENTRANCE_DEPTH - 0.6; z > CORRIDOR_END; z -= BEAM_SPACING) {
    const beam = box(z > 0 ? ENTRANCE_WIDTH : CORRIDOR_WIDTH, 0.16, 0.14, MAT.beam, 0, CEILING - 0.08, z)
    beam.castShadow = false
    group.add(beam)
  }

  // Entrance walls: plaster above oak panelling, a window in the right wall.
  const wallPlaster = plaster()
  const wallMat = new THREE.MeshStandardMaterial({ map: wallPlaster, roughness: 0.95 })
  const panelMat = new THREE.MeshStandardMaterial({ map: shelfWoodV, roughness: 0.6 })
  const wallT = WINDOW.depth
  const wz0 = WINDOW.z - WINDOW.width / 2
  const wz1 = WINDOW.z + WINDOW.width / 2
  group.add(box(wallT, CEILING, ENTRANCE_DEPTH, wallMat, -EHALF - wallT / 2, CEILING / 2, ENTRANCE_DEPTH / 2))
  const rx = EHALF + wallT / 2
  group.add(box(wallT, CEILING, wz0, wallMat, rx, CEILING / 2, wz0 / 2))
  group.add(box(wallT, CEILING, ENTRANCE_DEPTH - wz1, wallMat, rx, CEILING / 2, (wz1 + ENTRANCE_DEPTH) / 2))
  group.add(box(wallT, WINDOW.bottom, WINDOW.width, wallMat, rx, WINDOW.bottom / 2, WINDOW.z))
  group.add(box(wallT, CEILING - WINDOW.top, WINDOW.width, wallMat, rx, (WINDOW.top + CEILING) / 2, WINDOW.z))
  group.add(box(ENTRANCE_WIDTH + 0.7, CEILING, 0.2, wallMat, 0, CEILING / 2, ENTRANCE_DEPTH + 0.1))
  // Front wall where the corridor begins.
  const front = EHALF - HALF
  for (const side of [-1, 1]) group.add(box(front, CEILING, 0.24, wallMat, side * (HALF + front / 2), CEILING / 2, 0.12))
  // Panelling below a dado rail, kept under the window sill.
  const railY = WINDOW.bottom - 0.1
  for (const side of [-1, 1]) {
    for (let z = 0.6; z < ENTRANCE_DEPTH; z += 0.7) {
      group.add(box(0.02, railY - 0.2, 0.62, panelMat, side * (EHALF - 0.01), railY / 2 + 0.06, z))
    }
    group.add(box(0.03, 0.06, ENTRANCE_DEPTH - 0.24, MAT.beam, side * (EHALF - 0.015), railY, ENTRANCE_DEPTH / 2 + 0.12))
    group.add(box(front - 0.1, railY - 0.2, 0.02, panelMat, side * (HALF + front / 2), railY / 2 + 0.06, 0.25))
    group.add(box(front, 0.06, 0.03, MAT.beam, side * (HALF + front / 2), railY, 0.255))
  }
  // Door behind the start position. It swings into the room on its right-hand hinge; behind it is daylight.
  const door = new THREE.Group()
  door.position.set(DOOR.hingeX, 0, ENTRANCE_DEPTH - 0.03)
  const panel = box(DOOR.width, DOOR.height, 0.06, new THREE.MeshStandardMaterial({ map: darkWood, roughness: 0.55 }), -DOOR.width / 2, DOOR.height / 2, 0)
  const knob = sphere(0.03, MAT.brass, -DOOR.width + 0.1, 1.05, -0.05)
  panel.userData.door = true
  knob.userData.door = true
  door.add(panel, knob)
  group.add(door)
  const daylight = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.width - 0.02, DOOR.height - 0.01), new THREE.MeshBasicMaterial({ color: '#fff4dc', fog: false, toneMapped: false }))
  daylight.rotation.y = Math.PI
  daylight.position.set(DOOR.hingeX - DOOR.width / 2, DOOR.height / 2, ENTRANCE_DEPTH - 0.001)
  group.add(daylight)

  // Window: deep recess, frame with muntins, inner sill.
  const frameMat = new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: 0.5 })
  const fx = EHALF + wallT - 0.07
  const h = WINDOW.top - WINDOW.bottom
  group.add(box(0.06, 0.06, WINDOW.width, frameMat, fx, WINDOW.top - 0.03, WINDOW.z))
  group.add(box(0.06, 0.06, WINDOW.width, frameMat, fx, WINDOW.bottom + 0.03, WINDOW.z))
  group.add(box(0.06, h, 0.06, frameMat, fx, WINDOW.bottom + h / 2, wz0 + 0.03))
  group.add(box(0.06, h, 0.06, frameMat, fx, WINDOW.bottom + h / 2, wz1 - 0.03))
  group.add(box(0.04, h, 0.04, frameMat, fx, WINDOW.bottom + h / 2, WINDOW.z))
  for (const t of [0.36, 0.68]) group.add(box(0.04, 0.04, WINDOW.width, frameMat, fx, WINDOW.bottom + h * t, WINDOW.z))
  group.add(box(wallT + 0.08, 0.05, WINDOW.width + 0.16, new THREE.MeshStandardMaterial({ map: shelfWoodH, roughness: 0.5 }), EHALF + wallT / 2 - 0.04, WINDOW.bottom + 0.025, WINDOW.z))

  const outdoor = buildOutdoor()
  group.add(outdoor.group)

  // Moonlight through the window.
  const moon = new THREE.DirectionalLight('#a9bdf0', 1.4)
  moon.position.set(EHALF + 4, 3.4, WINDOW.z - 0.8)
  moon.target.position.set(-0.6, 0, WINDOW.z + 0.4)
  moon.castShadow = true
  moon.shadow.mapSize.set(1024, 1024)
  moon.shadow.camera.left = -3.5
  moon.shadow.camera.right = 3.5
  moon.shadow.camera.top = 3.5
  moon.shadow.camera.bottom = -3.5
  moon.shadow.bias = -0.0005
  moon.shadow.radius = 4
  group.add(moon, moon.target)

  const cat = buildCat()
  cat.position.set(EHALF + 0.16, WINDOW.bottom + 0.05, WINDOW.z - 0.05)
  cat.rotation.y = -2.5
  group.add(cat)

  // Reading nook: rug, armchair, side table with cup, floor lamp.
  const rugMaps = rugTexture()
  const rug = new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.014, 1.6, 2, 0.006), new THREE.MeshStandardMaterial({ map: rugMaps.map, bumpMap: rugMaps.bump, bumpScale: 3, roughness: 1 }))
  rug.rotation.y = 0.5
  rug.position.set(-1.0, 0.007, 3.15)
  rug.receiveShadow = true
  group.add(rug)

  const chair = buildArmchair()
  chair.position.set(-1.45, 0, 3.4)
  chair.rotation.y = Math.PI / 2 + 0.5
  group.add(chair)

  const table = new THREE.Group()
  const tableWood = new THREE.MeshStandardMaterial({ map: woodGrain([128, 86, 52], true, 31), roughness: 0.4 })
  const legWood = new THREE.MeshStandardMaterial({ map: darkWood, roughness: 0.5 })
  // Low rectangular coffee table with a shelf below.
  table.add(rounded(0.95, 0.04, 0.52, 0.012, tableWood, 0, TABLE.top - 0.02, 0))
  table.add(box(0.85, 0.025, 0.44, tableWood, 0, 0.12, 0))
  for (const [x, z] of [[-0.42, -0.21], [0.42, -0.21], [-0.42, 0.21], [0.42, 0.21]]) {
    table.add(box(0.045, TABLE.top - 0.04, 0.045, legWood, x, (TABLE.top - 0.04) / 2, z))
  }
  // A folded newspaper and a little candle on the lower shelf.
  table.add(box(0.3, 0.02, 0.22, new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.95 }), -0.2, 0.143, 0.02))
  table.add(cylinder(0.035, 0.035, 0.07, new THREE.MeshStandardMaterial({ color: '#efe3c8', roughness: 0.7 }), 0.25, 0.168, 0, 16))
  const cup = new THREE.Group()
  const porcelain = new THREE.MeshStandardMaterial({ color: '#f6f1e8', roughness: 0.25 })
  cup.add(cylinder(0.045, 0.036, 0.085, porcelain, 0, 0.0425, 0, 28))
  cup.add(cylinder(0.04, 0.04, 0.004, new THREE.MeshStandardMaterial({ color: '#5a3320', roughness: 0.15 }), 0, 0.078, 0, 28))
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 10, 20), porcelain)
  handle.position.set(0.05, 0.045, 0)
  handle.castShadow = true
  cup.add(handle)
  cup.add(cylinder(0.075, 0.07, 0.01, porcelain, 0, 0.005, 0, 28))
  cup.position.set(TABLE_SPOTS.cup, TABLE.top, 0.02)
  table.add(cup)
  const steam: THREE.Mesh[] = []
  for (let i = 0; i < 4; i += 1) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, depthWrite: false }))
    puff.position.set(TABLE_SPOTS.cup, TABLE.top + 0.12, 0.02)
    puff.userData.keep = true
    steam.push(puff)
    table.add(puff)
  }
  table.position.set(TABLE.x, 0, TABLE.z)
  table.rotation.y = TABLE_ROT_Y
  group.add(table)

  const lamp = new THREE.Group()
  lamp.add(cylinder(0.16, 0.18, 0.025, MAT.iron, 0, 0.0125, 0, 32))
  lamp.add(cylinder(0.012, 0.012, 1.55, MAT.brass, 0, 0.78, 0, 10))
  const shadeMat = new THREE.MeshStandardMaterial({ color: '#f3dfb5', emissive: '#ffb45e', emissiveIntensity: 0.9, roughness: 0.8, side: THREE.DoubleSide })
  const shade = cylinder(0.15, 0.22, 0.28, shadeMat, 0, 1.6, 0, 32, true)
  shade.castShadow = false
  lamp.add(shade)
  const lampLight = new THREE.SpotLight('#ffc27a', 9, 6, 1.1, 0.8, 2)
  lampLight.position.set(0, 1.5, 0)
  lampLight.target.position.set(0.6, 0, -0.7)
  lampLight.castShadow = true
  lampLight.shadow.mapSize.set(1024, 1024)
  lampLight.shadow.bias = -0.0004
  lampLight.shadow.radius = 5
  lamp.add(lampLight, lampLight.target)
  const glow = new THREE.PointLight('#ffb766', 1.2, 3, 2)
  glow.position.set(0, 1.75, 0)
  lamp.add(glow)
  lamp.position.set(-1.95, 0, 4.05)
  group.add(lamp)

  group.add(buildCrate())

  // Tall plant in the corner by the corridor.
  const plant = new THREE.Group()
  plant.add(cylinder(0.2, 0.15, 0.42, new THREE.MeshStandardMaterial({ color: '#8a4b33', roughness: 0.8 }), 0, 0.21, 0, 28))
  plant.add(cylinder(0.012, 0.016, 1.0, MAT.beam, 0, 0.8, 0, 8))
  const leaf = new THREE.MeshStandardMaterial({ color: '#2f5b34', roughness: 0.7 })
  const prnd = random(5)
  for (let i = 0; i < 26; i += 1) {
    const a = prnd() * Math.PI * 2
    const r = 0.1 + prnd() * 0.28
    const l = sphere(0.09 + prnd() * 0.06, leaf, Math.cos(a) * r, 0.75 + prnd() * 0.85, Math.sin(a) * r)
    l.scale.set(1, 0.45, 0.7)
    l.rotation.set(prnd(), a, prnd() * 0.6)
    plant.add(l)
  }
  plant.position.set(-EHALF + 0.4, 0, 0.6)
  group.add(plant)

  // Pendant lamps down the corridor. Only the near ones cast shadows.
  const glassMat = new THREE.MeshStandardMaterial({ color: '#284a3a', roughness: 0.35, metalness: 0.4, side: THREE.DoubleSide })
  for (let i = 0; i < LAMP_COUNT; i += 1) {
    const z = LAMP_START - i * LAMP_SPACING
    const pendant = new THREE.Group()
    pendant.add(cylinder(0.006, 0.006, 0.55, MAT.iron, 0, CEILING - 0.275, 0, 6))
    pendant.add(cylinder(0.05, 0.05, 0.06, MAT.brass, 0, CEILING - 0.58, 0, 16))
    const glass = cylinder(0.07, 0.2, 0.2, glassMat, 0, CEILING - 0.7, 0, 32, true)
    glass.castShadow = false
    pendant.add(glass)
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff0c8' }))
    bulb.position.y = CEILING - 0.76
    bulb.userData.keep = true
    pendant.add(bulb)
    if (i < SPOT_LAMPS) {
      const spot = new THREE.SpotLight('#ffd49a', 16, 9, 1.15, 0.75, 2)
      spot.position.set(0, CEILING - 0.78, 0)
      spot.target.position.set(0, 0, 0)
      spot.castShadow = true
      spot.shadow.mapSize.set(1024, 1024)
      spot.shadow.bias = -0.0004
      spot.shadow.radius = 6
      spot.shadow.camera.near = 0.1
      spot.shadow.camera.far = 6
      pendant.add(spot, spot.target)
      const fill = new THREE.PointLight('#ffcf8f', 1.1, 3.5, 2)
      fill.position.y = CEILING - 0.6
      pendant.add(fill)
    }
    // Cords and shades would throw odd moonlight shadows on the walls.
    pendant.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = false })
    pendant.position.z = z
    group.add(pendant)
  }

  // A fixed number of lights for all other lamps: the scene moves them to the lamps around the camera.
  // Changing the number of lights would recompile every material.
  const lampLights = Array.from({ length: LAMP_LIGHTS }, () => {
    const point = new THREE.PointLight('#ffcf8f', 0, 6, 2)
    point.position.y = CEILING - 0.8
    group.add(point)
    return point
  })

  return {
    group,
    floor,
    lampLights,
    door,
    sky: outdoor.sky,
    moon: outdoor.moon,
    sun: outdoor.sun,
    windowLight: moon,
    cabinGlow: outdoor.cabinGlow,
    cabinWindows: outdoor.cabinWindows,
    cat,
    steam,
    weatherBox: { minX: EHALF + 0.45, maxX: EHALF + 1.3, minY: WINDOW.bottom - 0.2, maxY: WINDOW.top + 0.4, minZ: wz0 - 0.6, maxZ: wz1 + 0.6 },
  }
}

/** Soft wool rug: warm cream with a fine weave and a slim rust border. */
function rugTexture(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const w = 1024, h = 744
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const b = document.createElement('canvas'); b.width = w; b.height = h
  const ctx = c.getContext('2d')!
  const bctx = b.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const bump = bctx.createImageData(w, h)
  const rnd = random(61)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y)
      const weave = ((x >> 1) + (y >> 1)) % 2 ? 1 : 0.94
      const fleck = 0.92 + rnd() * 0.1
      let r = 226, g = 212, bl = 186
      if (edge > 34 && edge < 48) { r = 158; g = 82; bl = 56 }
      else if (edge > 60 && edge < 64) { r = 186; g = 140; bl = 104 }
      const i = (y * w + x) * 4
      img.data[i] = r * weave * fleck
      img.data[i + 1] = g * weave * fleck
      img.data[i + 2] = bl * weave * fleck
      img.data[i + 3] = 255
      bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = 255 * weave * fleck
      bump.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  bctx.putImageData(bump, 0, 0)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return { map, bump: new THREE.CanvasTexture(b) }
}

function buildArmchair(): THREE.Group {
  const chair = new THREE.Group()
  const velvet = new THREE.MeshPhysicalMaterial({ color: '#7d1b22', roughness: 0.88, sheen: 1, sheenColor: new THREE.Color('#e07a7a'), sheenRoughness: 0.45 })
  const cushion = new THREE.MeshPhysicalMaterial({ color: '#8f232b', roughness: 0.88, sheen: 1, sheenColor: new THREE.Color('#f09090'), sheenRoughness: 0.4 })
  chair.add(rounded(0.86, 0.3, 0.82, 0.08, velvet, 0, 0.27, 0))
  chair.add(rounded(0.66, 0.16, 0.66, 0.07, cushion, 0, 0.48, 0.06))
  const backrest = rounded(0.86, 0.72, 0.2, 0.09, velvet, 0, 0.75, -0.32)
  backrest.rotation.x = -0.12
  chair.add(backrest)
  const backCushion = rounded(0.62, 0.5, 0.14, 0.07, cushion, 0, 0.78, -0.2)
  backCushion.rotation.x = -0.15
  chair.add(backCushion)
  chair.add(rounded(0.16, 0.42, 0.8, 0.07, velvet, -0.39, 0.5, 0.01))
  chair.add(rounded(0.16, 0.42, 0.8, 0.07, velvet, 0.39, 0.5, 0.01))
  // Knitted throw over one arm and a pillow.
  chair.add(rounded(0.2, 0.44, 0.5, 0.03, new THREE.MeshStandardMaterial({ color: '#c9a36a', roughness: 1 }), 0.4, 0.5, 0.05))
  const pillow = rounded(0.34, 0.3, 0.1, 0.05, new THREE.MeshStandardMaterial({ color: '#d9c7a3', roughness: 0.95 }), 0.15, 0.68, -0.12)
  pillow.rotation.set(-0.2, 0, 0.25)
  chair.add(pillow)
  for (const [x, z] of [[-0.36, -0.34], [0.36, -0.34], [-0.36, 0.34], [0.36, 0.34]]) {
    chair.add(cylinder(0.025, 0.018, 0.12, MAT.beam, x, 0.06, z, 10))
  }
  return chair
}

function buildCrate(): THREE.Group {
  const group = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ map: woodGrain([168, 128, 84], true, 21), roughness: 0.85 })
  const w = 0.45, d = 0.6
  group.add(box(w, 0.025, d, wood, 0, 0.0125, 0))
  for (const y of [0.07, 0.2]) {
    for (const x of [-w / 2, w / 2]) group.add(box(0.02, 0.1, d, wood, x, y, 0))
    for (const z of [-d / 2, d / 2]) group.add(box(w, 0.1, 0.02, wood, 0, y, z))
  }
  group.position.set(CRATE.x, 0, CRATE.z)
  return group
}

/** Short black fur: near-black with fine hair noise, plus a matching bump map. */
function furTexture(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const w = 256, h = 256
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const b = document.createElement('canvas'); b.width = w; b.height = h
  const ctx = c.getContext('2d')!
  const bctx = b.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const bump = bctx.createImageData(w, h)
  const rnd = random(88)
  for (let i = 0; i < w * h; i += 1) {
    const strand = rnd()
    const v = 22 + strand * 16
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v + 6
    img.data[i * 4 + 3] = 255
    bump.data[i * 4] = bump.data[i * 4 + 1] = bump.data[i * 4 + 2] = strand * 255
    bump.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  bctx.putImageData(bump, 0, 0)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  const bumpTex = new THREE.CanvasTexture(b)
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping
  return { map, bump: bumpTex }
}

/** A cute black cat sitting upright on the sill, big round eyes, tail curled round its paws. Local +x is where it looks. */
function buildCat(): THREE.Group {
  const cat = new THREE.Group()
  const furTex = furTexture()
  // A bluish sheen keeps the black fur readable in the dim room.
  const fur = new THREE.MeshPhysicalMaterial({
    map: furTex.map, bumpMap: furTex.bump, bumpScale: 0.8, roughness: 0.85,
    sheen: 1, sheenColor: new THREE.Color('#8a94b8'), sheenRoughness: 0.45,
  })
  const pink = new THREE.MeshStandardMaterial({ color: '#e99aa8', roughness: 0.6 })
  const iris = new THREE.MeshPhysicalMaterial({ color: '#f2c230', emissive: '#6b4a00', emissiveIntensity: 0.6, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02 })
  const pupil = new THREE.MeshStandardMaterial({ color: '#050405', roughness: 0.15 })
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const whiskerMat = new THREE.MeshStandardMaterial({ color: '#cfcfd6', roughness: 0.4 })

  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, parent: THREE.Object3D = cat) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(sx, sy, sz)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const ball = (r: number) => new THREE.SphereGeometry(r, 40, 28)

  // Round haunches and a soft pear-shaped chest.
  part(ball(0.1), fur, -0.03, 0.075, 0, 1.05, 0.78, 1.15)
  const body = part(ball(0.072), fur, 0.015, 0.15, 0, 0.95, 1.35, 0.95)
  body.name = 'body'
  body.userData.baseY = 1.35
  // Front legs and little round paws.
  for (const z of [-0.03, 0.03]) {
    part(new THREE.CapsuleGeometry(0.017, 0.1, 6, 12), fur, 0.055, 0.075, z)
    part(ball(0.022), fur, 0.068, 0.014, z, 1.3, 0.6, 1)
  }

  // Big round head, slightly tilted for charm.
  const head = new THREE.Group()
  head.position.set(0.035, 0.27, 0)
  head.rotation.set(0.12, 0, 0.05)
  cat.add(head)
  part(ball(0.075), fur, 0, 0, 0, 0.92, 0.88, 1.05, head)
  for (const s of [-1, 1]) {
    // Fluffy cheeks.
    part(ball(0.034), fur, 0.02, -0.03, s * 0.042, 1, 0.8, 1, head)
    // Ears with pink insides.
    const ear = part(new THREE.ConeGeometry(0.032, 0.06, 16), fur, -0.008, 0.066, s * 0.042, 1, 1, 0.6, head)
    ear.rotation.set(s * 0.38, 0, -0.08)
    const inner = part(new THREE.ConeGeometry(0.021, 0.042, 16), pink, 0.004, 0.062, s * 0.042, 0.5, 1, 0.5, head)
    inner.rotation.set(s * 0.38, 0, -0.08)
    // Large golden eyes with big round pupils and two highlights.
    const eye = new THREE.Group()
    eye.position.set(0.056, 0.008, s * 0.03)
    eye.rotation.set(0, -s * 0.5, 0)
    head.add(eye)
    part(ball(0.021), iris, 0, 0, 0, 0.45, 1.05, 1, eye)
    part(ball(0.016), pupil, 0.0035, -0.001, 0, 0.4, 1.05, 0.95, eye)
    part(ball(0.0055), shine, 0.0105, 0.008, -0.005, 1, 1, 1, eye).castShadow = false
    part(ball(0.0026), shine, 0.0105, -0.007, 0.006, 1, 1, 1, eye).castShadow = false
    // Whiskers.
    for (let k = 0; k < 3; k += 1) {
      const whisker = part(new THREE.CylinderGeometry(0.0006, 0.0003, 0.085, 4), whiskerMat, 0.058, -0.03 + k * 0.006, s * 0.05, 1, 1, 1, head)
      whisker.rotation.set(Math.PI / 2 + s * (0.14 - k * 0.14), 0, s * -0.2)
      whisker.castShadow = false
    }
  }
  // Tiny pink nose.
  const nose = part(ball(0.0075), pink, 0.068, -0.016, 0, 0.6, 0.65, 1.1, head)
  nose.castShadow = false

  // Tail curled round the front paws.
  const tail = new THREE.Group()
  tail.name = 'tail'
  tail.userData.baseRot = 0
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.12, 0.03, -0.06), new THREE.Vector3(-0.08, 0.018, -0.12), new THREE.Vector3(0.02, 0.016, -0.11),
    new THREE.Vector3(0.09, 0.016, -0.07), new THREE.Vector3(0.11, 0.02, -0.02),
  ])
  part(new THREE.TubeGeometry(curve, 40, 0.019, 12, false), fur, 0, 0, 0, 1, 1, 1, tail)
  part(ball(0.019), fur, 0.11, 0.02, -0.02, 1, 1, 1, tail)
  cat.add(tail)
  return cat
}

// ---------- shelves ----------

const BOOK_COLORS = ['#5c1f1f', '#7a2e22', '#1f2f4f', '#263d2c', '#3d2a1c', '#5a4425', '#8a6a3a', '#2b2b2b', '#6b5a48', '#4a1e33', '#2d4a52', '#a38b5f', '#3a3352', '#6f2d2d']

export interface ShelfStructure {
  group: THREE.Group
  dispose: () => void
}

/** All shelf carcasses along both walls plus the old library books that fill them. */
export function buildShelves(layout: Layout): ShelfStructure {
  const group = new THREE.Group()
  const loopStart = loopStartUnits(layout.used)
  const perWall = unitsPerWall(loopStart)
  const units: { wall: Wall; index: number; userShelf: boolean }[] = []
  for (const wall of ['left', 'right'] as Wall[]) {
    const userUnits = Math.round(layout.used[wall] / UNIT_WIDTH)
    for (let i = 0; i < perWall; i += 1) units.push({ wall, index: i, userShelf: i < userUnits })
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1)
  const boards = new THREE.InstancedMesh(unitBox, MAT.board, units.length * (BOARD_Y.length + 2))
  const sides = new THREE.InstancedMesh(unitBox, MAT.side, units.length + 2)
  const backs = new THREE.InstancedMesh(unitBox, MAT.back, units.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const s = new THREE.Vector3()
  const p = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  let nb = 0, ns = 0, nk = 0

  const place = (mesh: THREE.InstancedMesh, index: number, wall: Wall, along: number, lx: number, y: number, lz: number, sx: number, sy: number, sz: number, rotY = 0) => {
    const w = shelfToWorld({ wall, x: wallX(wall), z: -along }, lx, lz)
    q.setFromAxisAngle(up, (wall === 'left' ? Math.PI / 2 : -Math.PI / 2) + rotY)
    m.compose(p.set(w.x, y, w.z), q, s.set(sx, sy, sz))
    mesh.setMatrixAt(index, m)
  }

  for (const u of units) {
    const along = u.index * UNIT_WIDTH + UNIT_WIDTH / 2
    for (const y of BOARD_Y) place(boards, nb++, u.wall, along, 0, y, 0, UNIT_WIDTH, BOARD_THICKNESS, SHELF_DEPTH)
    // Plinth and crown up to the ceiling.
    place(boards, nb++, u.wall, along, 0, 0.05, SHELF_DEPTH / 2 - 0.01, UNIT_WIDTH, 0.1, 0.02)
    place(boards, nb++, u.wall, along, 0, (BOARD_Y[BOARD_Y.length - 1] + CEILING) / 2, SHELF_DEPTH / 2 - 0.005, UNIT_WIDTH, CEILING - BOARD_Y[BOARD_Y.length - 1], 0.03)
    place(backs, nk++, u.wall, along, 0, CEILING / 2, -SHELF_DEPTH / 2 + 0.01, UNIT_WIDTH, CEILING, 0.02)
  }
  // A side panel between every two units and at both ends of each wall. Local x runs the opposite way
  // on the two walls, so the panels are placed by their distance from the entrance.
  for (const wall of ['left', 'right'] as Wall[]) {
    for (let i = 0; i <= perWall; i += 1) place(sides, ns++, wall, i * UNIT_WIDTH, 0, CEILING / 2, 0, 0.035, CEILING, SHELF_DEPTH + 0.01)
  }
  boards.count = nb; sides.count = ns; backs.count = nk
  for (const mesh of [boards, sides, backs]) {
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.instanceMatrix.needsUpdate = true
    group.add(mesh)
  }

  // Old library books: generated per unit, the same every time.
  const bookBox = new THREE.BoxGeometry(1, 1, 1)
  const bookMat = new THREE.MeshStandardMaterial({ map: genericSpine(), roughness: 0.8 })
  const capacity = units.length * 7 * 30
  const books = new THREE.InstancedMesh(bookBox, bookMat, capacity)
  const color = new THREE.Color()
  let n = 0
  for (const u of units) {
    const along = u.index * UNIT_WIDTH + UNIT_WIDTH / 2
    const rows = u.userShelf ? DECOR_ROWS : [0, 1, 2, 3, 4, 5, 6]
    for (const row of rows) {
      const rnd = random((decorUnit(u.index, loopStart) + 1) * 977 + row * 131 + (u.wall === 'left' ? 7 : 13))
      const base = BOARD_Y[row] + BOARD_THICKNESS / 2
      const clear = BOARD_Y[row + 1] - BOARD_Y[row] - BOARD_THICKNESS - 0.02
      let x = 0.03
      const end = UNIT_WIDTH - 0.03
      const fill = rnd() < 0.15 ? 0.4 + rnd() * 0.4 : 1
      while (x < end * fill && n < capacity - 6) {
        const r = rnd()
        if (r < 0.04) { x += 0.06 + rnd() * 0.1; continue }
        if (r < 0.08 && end - x > 0.3) {
          const depth = 0.18 + rnd() * 0.06
          let y = base
          const count = 2 + Math.floor(rnd() * 4)
          for (let k = 0; k < count; k += 1) {
            const t = 0.025 + rnd() * 0.03
            const h = 0.22 + rnd() * 0.06
            place(books, n, u.wall, along, x + h / 2 - UNIT_WIDTH / 2, y + t / 2, SHELF_DEPTH / 2 - depth / 2 - 0.02, h, t, depth, (rnd() - 0.5) * 0.15)
            books.setColorAt(n++, color.set(BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)]).multiplyScalar(0.7 + rnd() * 0.5))
            y += t
          }
          x += 0.3
          continue
        }
        const t = 0.02 + rnd() * 0.038
        if (x + t > end) break
        const h = Math.min(clear, 0.2 + rnd() * 0.17)
        const depth = 0.16 + rnd() * 0.08
        place(books, n, u.wall, along, x + t / 2 - UNIT_WIDTH / 2, base + h / 2, SHELF_DEPTH / 2 - depth / 2 - 0.01 - rnd() * 0.02, t, h, depth)
        books.setColorAt(n++, color.set(BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)]).multiplyScalar(0.7 + rnd() * 0.5))
        x += t + 0.002
      }
    }
  }
  books.count = n
  books.castShadow = true
  books.receiveShadow = true
  books.instanceMatrix.needsUpdate = true
  if (books.instanceColor) books.instanceColor.needsUpdate = true
  group.add(books)

  return {
    group,
    dispose: () => {
      unitBox.dispose()
      bookBox.dispose()
      bookMat.map?.dispose()
      bookMat.dispose()
      for (const mesh of [boards, sides, backs, books]) mesh.dispose()
    },
  }
}
