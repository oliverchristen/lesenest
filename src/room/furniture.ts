import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  BOARD_THICKNESS, BOARD_Y, CEILING, CORRIDOR_END, CORRIDOR_WIDTH, CRATE, DECOR_ROWS, ENTRANCE_DEPTH, ENTRANCE_WIDTH, SHELF_DEPTH,
  BEAM_SPACING, LAMP_COUNT, LAMP_SPACING, LAMP_START, TABLE, TABLE_ROT_Y, TABLE_SPOTS, UNIT_WIDTH, WINDOW,
  decorUnit, loopStartUnits, shelfToWorld, unitsPerWall, wallX, type Layout, type Wall,
} from './layout'
import { buildOutdoor } from './outdoor'
import { chaletBoards, flameTexture, genericSpine, granite, softGlow, oakParquet, random, stackedStone, woodGrain, type Surface } from './textures'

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
  /** Heavy, weathered larch for the ceiling beams. */
  timber: new THREE.MeshStandardMaterial({ map: woodGrain([150, 112, 76], true, 61), roughness: 0.85 }),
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

/**
 * Scales a box's texture coordinates so that one texture tile covers `tile` metres on every face,
 * instead of stretching the texture over each face.
 */
function tiled(mesh: THREE.Mesh, tile = 1): THREE.Mesh {
  const { width, height, depth } = (mesh.geometry as THREE.BoxGeometry).parameters
  const uv = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute
  // Face order of a BoxGeometry: +x, -x, +y, -y, +z, -z with four vertices each.
  const faces: [number, number][] = [[depth, height], [depth, height], [width, depth], [width, depth], [width, height], [width, height]]
  faces.forEach(([u, v], face) => {
    for (let k = face * 4; k < face * 4 + 4; k += 1) uv.setXY(k, (uv.getX(k) * u) / tile, (uv.getY(k) * v) / tile)
  })
  uv.needsUpdate = true
  return mesh
}

function surfaceMaterial(surface: Surface, bumpScale: number, roughness: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ map: surface.map, bumpMap: surface.bump, bumpScale, roughness })
}

/** A log niche in the left entrance wall, beside the fireplace. */
const NICHE = { z: 4.85, width: 0.75, bottom: 0.32, top: 1.02, depth: 0.3 }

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
  /** Flames and light of the fireplace, animated by the scene. */
  fire: Fire
  /** Lights that move along with the camera from lamp to lamp further down the corridor. */
  lampLights: THREE.PointLight[]
  weatherBox: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
  /** Rewards for a growing library, hidden until earned: globe, fairy lights, grandfather clock. */
  decor: THREE.Group[]
  /** The clock's pendulum, swung by the scene. */
  pendulum: THREE.Object3D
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

  // Board ceiling with heavy timber beams, like an old chalet.
  const ceilingBoards = chaletBoards(27)
  // One tile per metre, so the ceiling repeats with the corridor.
  for (const map of [ceilingBoards.map, ceilingBoards.bump]) map.repeat.set(ENTRANCE_WIDTH, length)
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(ENTRANCE_WIDTH, length),
    new THREE.MeshStandardMaterial({ map: ceilingBoards.map, bumpMap: ceilingBoards.bump, bumpScale: 1.5, color: '#d8c6ae', roughness: 0.9 }),
  )
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(0, CEILING, floor.position.z)
  ceiling.receiveShadow = true
  group.add(ceiling)
  for (let z = ENTRANCE_DEPTH - 0.6; z > CORRIDOR_END; z -= BEAM_SPACING) {
    const beam = tiled(box(z > 0 ? ENTRANCE_WIDTH : CORRIDOR_WIDTH, 0.22, 0.2, MAT.timber, 0, CEILING - 0.11, z), 1.2)
    beam.castShadow = false
    group.add(beam)
  }

  // Entrance walls clad in weathered boards, a window in the right wall and a log niche in the left one.
  const wallMat = surfaceMaterial(chaletBoards(), 1.6, 0.85)
  const wallT = WINDOW.depth
  const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => group.add(tiled(box(w, h, d, wallMat, x, y, z)))
  const wallWithOpening = (x: number, hole: { z: number; width: number; bottom: number; top: number }) => {
    const z0 = hole.z - hole.width / 2
    const z1 = hole.z + hole.width / 2
    wall(wallT, CEILING, z0, x, CEILING / 2, z0 / 2)
    wall(wallT, CEILING, ENTRANCE_DEPTH - z1, x, CEILING / 2, (z1 + ENTRANCE_DEPTH) / 2)
    wall(wallT, hole.bottom, hole.width, x, hole.bottom / 2, hole.z)
    wall(wallT, CEILING - hole.top, hole.width, x, (hole.top + CEILING) / 2, hole.z)
  }
  const wz0 = WINDOW.z - WINDOW.width / 2
  const wz1 = WINDOW.z + WINDOW.width / 2
  wallWithOpening(-EHALF - wallT / 2, NICHE)
  wallWithOpening(EHALF + wallT / 2, WINDOW)
  wall(ENTRANCE_WIDTH + 0.7, CEILING, 0.2, 0, CEILING / 2, ENTRANCE_DEPTH + 0.1)
  // Front wall where the corridor begins.
  const front = EHALF - HALF
  for (const side of [-1, 1]) wall(front, CEILING, 0.24, side * (HALF + front / 2), CEILING / 2, 0.12)
  group.add(buildLogNiche())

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
  rug.position.set(-1.4, 0.007, 3.15)
  rug.receiveShadow = true
  group.add(rug)

  const chair = buildArmchair()
  chair.position.set(-1.85, 0, 3.4)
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
  lamp.position.set(-2.35, 0, 4.05)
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
  plant.position.set(-HALF - 0.55, 0, 0.5)
  group.add(plant)

  const fireplace = buildFireplace()
  group.add(fireplace.group)

  // Pendant lamps down the corridor. Only the near ones cast shadows.
  const shadeFabric = new THREE.MeshStandardMaterial({ color: '#f4ece0', emissive: '#ffd9a0', emissiveIntensity: 0.55, roughness: 0.95, side: THREE.DoubleSide })
  for (let i = 0; i < LAMP_COUNT; i += 1) {
    const z = LAMP_START - i * LAMP_SPACING
    const pendant = new THREE.Group()
    pendant.add(cylinder(0.006, 0.006, 0.55, MAT.iron, 0, CEILING - 0.275, 0, 6))
    pendant.add(cylinder(0.03, 0.03, 0.05, MAT.iron, 0, CEILING - 0.6, 0, 16))
    // Linen drum shade.
    pendant.add(cylinder(0.19, 0.19, 0.24, shadeFabric, 0, CEILING - 0.7, 0, 32, true))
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

  const decor = buildDecor()
  for (const g of decor.groups) {
    g.visible = false
    group.add(g)
  }

  return {
    group,
    floor,
    lampLights,
    door,
    fire: fireplace.fire,
    sky: outdoor.sky,
    moon: outdoor.moon,
    sun: outdoor.sun,
    windowLight: moon,
    cabinGlow: outdoor.cabinGlow,
    cabinWindows: outdoor.cabinWindows,
    cat,
    steam,
    decor: decor.groups,
    pendulum: decor.pendulum,
    weatherBox: { minX: EHALF + 0.45, maxX: EHALF + 1.3, minY: WINDOW.bottom - 0.2, maxY: WINDOW.top + 0.4, minZ: wz0 - 0.6, maxZ: wz1 + 0.6 },
  }
}

export interface Fire {
  /** The fire's light into the room; `userData.base` is its resting intensity. */
  light: THREE.PointLight
  /** Flame sprites with their resting size, position and phase in userData. */
  flames: THREE.Sprite[]
  embers: THREE.MeshBasicMaterial
}

/** Resting brightness of the fire's light; it flickers gently around this. */
export const FIRE_INTENSITY = 7

/** Where the fireplace stands: against the left entrance wall, between the plant and the reading nook. */
export const FIREPLACE = { z: 1.6, width: 1.5, depth: 0.55 }

/**
 * A chalet fireplace: a column of dry-stacked grey stone up to the ceiling, a glass-fronted firebox in a
 * granite frame and an old timber beam as mantel. Built facing +z, then turned to face into the room.
 */
function buildFireplace(): { group: THREE.Group; fire: Fire } {
  const group = new THREE.Group()
  const { width, depth } = FIREPLACE
  const stone = surfaceMaterial(stackedStone(), 3, 0.95)
  const granitMat = new THREE.MeshStandardMaterial({ map: granite(), roughness: 0.55 })
  const soot = new THREE.MeshStandardMaterial({ color: '#141110', roughness: 1 })
  const bark = new THREE.MeshStandardMaterial({ color: '#2e2119', roughness: 1 })
  const oldWood = new THREE.MeshStandardMaterial({ map: woodGrain([112, 84, 58], true, 71), roughness: 0.9 })
  const opening = { w: 0.95, h: 0.56, y: 0.56 }
  const pillar = (width - opening.w) / 2
  const top = opening.y + opening.h

  // Stone column around the opening, up to the ceiling.
  group.add(tiled(box(width, opening.y, depth, stone, 0, opening.y / 2, depth / 2)))
  for (const side of [-1, 1]) group.add(tiled(box(pillar, opening.h, depth, stone, side * (opening.w / 2 + pillar / 2), opening.y + opening.h / 2, depth / 2)))
  group.add(tiled(box(width, CEILING - top, depth, stone, 0, (top + CEILING) / 2, depth / 2)))

  // Firebox: sooty inside, a granite frame and ledge, glass in front.
  const inner = depth - 0.1
  group.add(box(opening.w, opening.h, 0.04, soot, 0, opening.y + opening.h / 2, 0.1))
  for (const side of [-1, 1]) group.add(box(0.04, opening.h, inner, soot, side * (opening.w / 2 - 0.02), opening.y + opening.h / 2, 0.1 + inner / 2))
  group.add(box(opening.w, 0.04, inner, soot, 0, top - 0.02, 0.1 + inner / 2))
  group.add(box(opening.w, 0.02, inner, soot, 0, opening.y + 0.01, 0.1 + inner / 2))
  group.add(box(opening.w + 0.12, 0.06, 0.04, granitMat, 0, top + 0.03, depth + 0.02))
  for (const side of [-1, 1]) group.add(box(0.06, opening.h, 0.04, granitMat, side * (opening.w / 2 + 0.03), opening.y + opening.h / 2, depth + 0.02))
  group.add(box(opening.w + 0.36, 0.05, depth + 0.16, granitMat, 0, opening.y - 0.025, (depth + 0.16) / 2))
  const glassMat = new THREE.MeshStandardMaterial({ color: '#b8c8cf', transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0.5, depthWrite: false })
  glassMat.userData.outlineParameters = { visible: false }
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(opening.w, opening.h), glassMat)
  glass.position.set(0, opening.y + opening.h / 2, depth + 0.005)
  glass.userData.keep = true
  group.add(glass)

  // An old hand-hewn beam as mantel, with a candle on it.
  const beamTop = top + 0.06 + 0.28
  group.add(tiled(box(width + 0.14, 0.28, 0.3, oldWood, 0, top + 0.06 + 0.14, depth + 0.04), 1.2))
  group.add(cylinder(0.03, 0.03, 0.14, new THREE.MeshStandardMaterial({ color: '#f3ead6', roughness: 0.7 }), 0.5, beamTop + 0.07, depth + 0.04))

  // Logs on the firebox floor, embers underneath, flames on top.
  const floorY = opening.y + 0.02
  for (const [x, y, rz] of [[-0.14, 0.05, 0.15], [0.14, 0.05, -0.12], [0, 0.12, 0]] as const) {
    const log = cylinder(0.045, 0.05, 0.5, bark, x, floorY + y, 0.1 + inner / 2, 12)
    log.rotation.set(0, 0.35 * Math.sign(x || 1), Math.PI / 2 + rz)
    group.add(log)
  }
  // Grey ash on the firebox floor, with a soft red glow of embers under the logs.
  group.add(box(opening.w - 0.1, 0.012, inner - 0.08, new THREE.MeshStandardMaterial({ color: '#4a4440', roughness: 1 }), 0, floorY + 0.006, 0.1 + inner / 2))
  const embers = new THREE.MeshBasicMaterial({ map: softGlow(), color: '#ff5a14', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })
  embers.userData.outlineParameters = { visible: false }
  const emberBed = new THREE.Mesh(new THREE.PlaneGeometry(opening.w - 0.2, inner - 0.1), embers)
  emberBed.rotation.x = -Math.PI / 2
  emberBed.position.set(0, floorY + 0.03, 0.1 + inner / 2)
  emberBed.userData.keep = true
  group.add(emberBed)
  // A warm haze around the flames, as seen through the glass.
  const haze = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow(), color: '#ff8a3a', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }))
  haze.scale.set(0.8, 0.5, 1)
  haze.position.set(0, floorY + 0.2, 0.1 + inner / 2 + 0.05)
  group.add(haze)
  // Soft flame tongues as sprites that always face the viewer, layered from the back to the front.
  const flameMap = flameTexture()
  const flames: THREE.Sprite[] = []
  const tongues = [
    { x: -0.17, z: -0.05, w: 0.26, h: 0.3 },
    { x: 0.16, z: -0.04, w: 0.24, h: 0.27 },
    { x: -0.04, z: -0.02, w: 0.32, h: 0.4 },
    { x: 0.07, z: 0.01, w: 0.28, h: 0.34 },
    { x: -0.11, z: 0.03, w: 0.22, h: 0.22 },
    { x: 0.12, z: 0.04, w: 0.2, h: 0.2 },
    { x: 0, z: 0.05, w: 0.36, h: 0.16 },
  ]
  tongues.forEach((tongue, i) => {
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameMap, color: '#ffffff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }))
    flame.center.set(0.5, 0)
    flame.scale.set(tongue.w, tongue.h, 1)
    flame.position.set(tongue.x, floorY + 0.06, 0.1 + inner / 2 + tongue.z)
    flame.userData = { ...tongue, y: floorY + 0.06, z: flame.position.z, phase: i * 2.3 + 0.7 }
    group.add(flame)
    flames.push(flame)
  })
  const light = new THREE.PointLight('#ff9a52', FIRE_INTENSITY, 11, 1.3)
  light.position.set(0, opening.y + 0.3, depth + 0.35)
  light.userData.base = FIRE_INTENSITY
  light.userData.home = light.position.clone()
  group.add(light)

  // Face into the room from the left wall.
  group.rotation.y = Math.PI / 2
  group.position.set(-EHALF, 0, FIREPLACE.z)
  return { group, fire: { light, flames, embers } }
}

/** The recess in the left wall, black inside, stacked full of split logs with their cut ends showing. */
function buildLogNiche(): THREE.Group {
  const group = new THREE.Group()
  const { z, width, bottom, top, depth } = NICHE
  const h = top - bottom
  const black = new THREE.MeshStandardMaterial({ color: '#121010', roughness: 0.9 })
  const x0 = -EHALF
  group.add(box(0.02, h, width, black, x0 - depth, bottom + h / 2, z))
  for (const side of [-1, 1]) group.add(box(depth, h, 0.02, black, x0 - depth / 2, bottom + h / 2, z + side * (width / 2 - 0.01)))
  group.add(box(depth, 0.02, width, black, x0 - depth / 2, bottom + 0.01, z))
  group.add(box(depth, 0.02, width, black, x0 - depth / 2, top - 0.01, z))
  const bark = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.95 })
  const cut = new THREE.MeshStandardMaterial({ color: '#d2a86f', roughness: 0.9 })
  const rnd = random(77)
  let y = bottom + 0.02
  for (let row = 0; y < top - 0.12; row += 1) {
    const r = 0.055 + rnd() * 0.015
    const count = Math.floor((width - 0.04) / (2 * r + 0.01))
    for (let k = 0; k < count; k += 1) {
      // Split logs: wedge-shaped from few radial segments, or round.
      const segments = rnd() < 0.6 ? 3 + Math.floor(rnd() * 2) : 9
      const log = new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth - 0.03, segments), [bark, cut, cut])
      // Spin about its own axis, then lie it along x with the cut ends facing the room.
      log.rotation.set(0, rnd() * Math.PI, Math.PI / 2, 'ZYX')
      log.position.set(x0 - depth / 2 + 0.005, y + r, z - width / 2 + 0.03 + r + k * (2 * r + 0.01) + (row % 2) * 0.02)
      log.castShadow = true
      log.receiveShadow = true
      group.add(log)
    }
    y += 2 * r * 0.88
  }
  return group
}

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

// ---------- rewards ----------

function globeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#3f7fa8'
  ctx.fillRect(0, 0, 256, 128)
  const rnd = random(77)
  ctx.fillStyle = '#d9c27a'
  // Made-up continents: clusters of soft blobs.
  for (const [cx, cy] of [[50, 45], [70, 85], [135, 40], [150, 75], [205, 55], [215, 95]]) {
    for (let i = 0; i < 9; i += 1) {
      ctx.beginPath()
      ctx.ellipse(cx + (rnd() - 0.5) * 34, cy + (rnd() - 0.5) * 22, 8 + rnd() * 12, 6 + rnd() * 9, rnd() * 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.strokeStyle = 'rgb(255 255 255 / .25)'
  ctx.lineWidth = 1
  for (let y = 16; y < 128; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke() }
  for (let x = 0; x < 256; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke() }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function clockFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#f6ead2'
  ctx.beginPath()
  ctx.arc(128, 128, 124, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#3a2a1c'
  ctx.font = 'bold 30px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
  numerals.forEach((n, i) => {
    const a = (i / 12) * Math.PI * 2
    ctx.fillText(n, 128 + Math.sin(a) * 94, 128 - Math.cos(a) * 94)
  })
  // Hands at ten past ten, the friendly face of every clock in a shop window.
  ctx.strokeStyle = '#2b1d14'
  ctx.lineCap = 'round'
  ctx.lineWidth = 7
  ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.sin(-1.05) * 55, 128 - Math.cos(-1.05) * 55); ctx.stroke()
  ctx.lineWidth = 5
  ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.sin(1.05) * 80, 128 - Math.cos(1.05) * 80); ctx.stroke()
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/**
 * Pieces that arrive as the library grows. They only use their own glowing materials, never new lights:
 * a different light count would recompile every material in the room.
 */
function buildDecor(): { groups: THREE.Group[]; pendulum: THREE.Object3D } {
  // A globe on a turned wooden stand, between the crate and the window.
  const globe = new THREE.Group()
  globe.add(cylinder(0.2, 0.24, 0.05, MAT.beam, 0, 0.025, 0, 28))
  globe.add(cylinder(0.025, 0.035, 0.7, MAT.beam, 0, 0.4, 0, 12))
  const tilt = new THREE.Group()
  tilt.position.y = 0.98
  tilt.rotation.z = 0.41
  const ball = sphere(0.22, new THREE.MeshStandardMaterial({ map: globeTexture(), roughness: 0.45 }))
  ball.name = 'globe'
  tilt.add(ball)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.012, 8, 48), MAT.brass)
  ring.castShadow = true
  tilt.add(ring)
  globe.add(tilt)
  globe.position.set(EHALF - 0.5, 0, 1.75)

  // Fairy lights strung across the opening of the corridor.
  const lights = new THREE.Group()
  const points: THREE.Vector3[] = []
  for (let i = 0; i <= 20; i += 1) {
    const t = i / 20
    points.push(new THREE.Vector3(-HALF - 0.2 + t * (CORRIDOR_WIDTH + 0.4), CEILING - 0.12 - Math.sin(Math.PI * t) * 0.38, 0.06))
  }
  const curve = new THREE.CatmullRomCurve3(points)
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.004, 4), new THREE.MeshBasicMaterial({ color: '#2b2420' }))
  wire.userData.keep = true
  lights.add(wire)
  const colors = ['#ffd27a', '#ff9a6b', '#fff1c4', '#ffb3c7']
  const bulbGeometry = new THREE.SphereGeometry(0.022, 10, 8)
  for (let i = 1; i < 24; i += 1) {
    const bulb = new THREE.Mesh(bulbGeometry, new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }))
    bulb.userData = { keep: true, twinkle: i * 1.7 }
    bulb.position.copy(curve.getPoint(i / 24)).add(new THREE.Vector3(0, -0.03, 0))
    lights.add(bulb)
  }
  lights.name = 'fairy-lights'

  // A grandfather clock against the right wall, near the door.
  const clock = new THREE.Group()
  const wood = MAT.beam
  clock.add(box(0.56, 0.32, 0.34, wood, 0, 0.16, 0))
  clock.add(box(0.46, 1.25, 0.28, wood, 0, 0.94, 0))
  clock.add(box(0.56, 0.62, 0.34, wood, 0, 1.87, 0))
  clock.add(rounded(0.6, 0.12, 0.38, 0.03, wood, 0, 2.23, 0))
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), new THREE.MeshStandardMaterial({ map: clockFaceTexture(), roughness: 0.6 }))
  face.position.set(0, 1.88, 0.172)
  clock.add(face)
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.014, 8, 40), MAT.brass)
  bezel.position.copy(face.position)
  clock.add(bezel)
  // A glass door in the case shows the pendulum.
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 1.0), new THREE.MeshStandardMaterial({ color: '#1c1410', roughness: 0.2, metalness: 0.1 }))
  glass.position.set(0, 0.98, 0.141)
  clock.add(glass)
  const pendulum = new THREE.Group()
  pendulum.position.set(0, 1.45, 0.16)
  pendulum.add(cylinder(0.006, 0.006, 0.72, MAT.brass, 0, -0.36, 0, 6))
  const bob = cylinder(0.075, 0.075, 0.015, MAT.brass, 0, -0.74, 0, 24)
  bob.rotation.x = Math.PI / 2
  pendulum.add(bob)
  clock.add(pendulum)
  clock.position.set(EHALF - 0.2, 0, 5.4)
  clock.rotation.y = -Math.PI / 2

  return { groups: [globe, lights, clock], pendulum }
}
