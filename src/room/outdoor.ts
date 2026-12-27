import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ENTRANCE_WIDTH, OUTSIDE_LAYER, WINDOW } from './layout'
import { restyle } from './matte'
import { LANDSCAPES, type Landscape, type Season } from './season'
import { random } from './textures'

const HALF = ENTRANCE_WIDTH / 2
const GROUND_Y = -0.6

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

function texture(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function noise2(seed: number) {
  const rnd = random(seed)
  const size = 64
  const grid = Array.from({ length: size * size }, () => rnd())
  const at = (x: number, y: number) => grid[(((y % size) + size) % size) * size + (((x % size) + size) % size)]
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y)
    const fx = x - xi, fy = y - yi
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx
    return a + (b - a) * sy
  }
}

/** Night sky: deep blue to a pale horizon, stars and a faint haze. */
export function nightSky(weather: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(1024, 512)
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  if (weather === 'rain') {
    g.addColorStop(0, '#0d1116'); g.addColorStop(0.7, '#232b33'); g.addColorStop(1, '#3a434c')
  } else {
    g.addColorStop(0, '#050b1a'); g.addColorStop(0.55, '#14254a'); g.addColorStop(0.85, '#2f4775'); g.addColorStop(1, '#5a6f96')
  }
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1024, 512)
  const rnd = random(5)
  if (weather === 'rain') {
    // Heavy clouds.
    for (let i = 0; i < 60; i += 1) {
      const x = rnd() * 1024, y = rnd() * 380, r = 60 + rnd() * 140
      const cg = ctx.createRadialGradient(x, y, 0, x, y, r)
      cg.addColorStop(0, 'rgb(70 80 90 / .35)'); cg.addColorStop(1, 'rgb(70 80 90 / 0)')
      ctx.fillStyle = cg
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
  } else {
    for (let i = 0; i < 900; i += 1) {
      const y = Math.pow(rnd(), 1.4) * 420
      const a = (0.3 + rnd() * 0.7) * (1 - y / 520)
      ctx.fillStyle = `rgb(255 ${240 + rnd() * 15} ${220 + rnd() * 35} / ${a})`
      const s = rnd() < 0.05 ? 2 : 1
      ctx.fillRect(rnd() * 1024, y, s, s)
    }
    // Soft haze near the horizon.
    const haze = ctx.createLinearGradient(0, 360, 0, 512)
    haze.addColorStop(0, 'rgb(140 160 200 / 0)'); haze.addColorStop(1, 'rgb(150 170 210 / .35)')
    ctx.fillStyle = haze
    ctx.fillRect(0, 360, 1024, 152)
  }
  return texture(c)
}

/** A clear day: deep blue overhead, pale near the horizon, a few soft clouds. */
export function daySky(): THREE.CanvasTexture {
  const [c, ctx] = canvas(1024, 512)
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0, '#2f6fc4'); g.addColorStop(0.5, '#6fa6e0'); g.addColorStop(0.85, '#b9d7f2'); g.addColorStop(1, '#e8f2fb')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1024, 512)
  const rnd = random(12)
  for (let k = 0; k < 7; k += 1) {
    const cx = rnd() * 1024, cy = 80 + rnd() * 220
    for (let i = 0; i < 14; i += 1) {
      const x = cx + (rnd() - 0.5) * 220, y = cy + (rnd() - 0.5) * 40, r = 25 + rnd() * 45
      const cg = ctx.createRadialGradient(x, y, 0, x, y, r)
      cg.addColorStop(0, 'rgb(255 255 255 / .5)'); cg.addColorStop(1, 'rgb(255 255 255 / 0)')
      ctx.fillStyle = cg
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
  }
  return texture(c)
}

/** Layered mountain ranges in the colours of the season, transparent above. */
export function mountainTexture(landscape: Landscape): THREE.CanvasTexture {
  const [c, ctx] = canvas(2048, 512)
  const n = noise2(9)
  const ranges = [
    { base: 300, amp: 170, freq: 1 / 260, seed: 0 },
    { base: 360, amp: 120, freq: 1 / 180, seed: 40 },
    { base: 430, amp: 60, freq: 1 / 120, seed: 90 },
  ].map((shape, i) => ({ ...shape, ...landscape.ranges[i] }))
  for (const r of ranges) {
    const heights: number[] = []
    for (let x = 0; x < 2048; x += 1) {
      const v = n(x * r.freq + r.seed, r.seed) * 0.7 + n(x * r.freq * 3 + r.seed, r.seed + 3) * 0.3
      heights.push(r.base - v * r.amp)
    }
    for (let x = 0; x < 2048; x += 1) {
      const top = heights[x]
      const slope = (heights[Math.min(2047, x + 1)] - heights[Math.max(0, x - 1)]) / 2
      const grad = ctx.createLinearGradient(0, top, 0, 512)
      const lit = slope < 0 ? 1 : 0.75
      grad.addColorStop(0, `rgb(${r.top[0] * lit} ${r.top[1] * lit} ${r.top[2] * lit})`)
      grad.addColorStop(r.reach, `rgb(${r.color[0]} ${r.color[1]} ${r.color[2]})`)
      grad.addColorStop(1, `rgb(${r.color[0] * 0.8} ${r.color[1] * 0.8} ${r.color[2] * 0.8})`)
      ctx.fillStyle = grad
      ctx.fillRect(x, top, 1, 512 - top)
    }
  }
  return texture(c)
}

/** The ground of a season: snow, or grass with flowers or fallen leaves. One tile is about 4.5 m wide. */
export function groundTexture(landscape: Landscape): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  return landscape.meadow ? meadowTexture(landscape.meadow) : snowTexture()
}

function meadowTexture({ base, specks }: NonNullable<Landscape['meadow']>): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512
  const [c, ctx] = canvas(size, size)
  const [bc, bctx] = canvas(size, size)
  ctx.fillStyle = `rgb(${base.join(' ')})`
  ctx.fillRect(0, 0, size, size)
  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, size, size)
  const rnd = random(29)
  // Tufts of grass, some lighter and some darker than the rest.
  for (let i = 0; i < 9000; i += 1) {
    const x = rnd() * size, y = rnd() * size, shade = 0.82 + rnd() * 0.36
    ctx.fillStyle = `rgb(${base.map((v) => v * shade).join(' ')} / .5)`
    ctx.fillRect(x, y, 2, 4 + rnd() * 6)
    const grey = Math.round(80 + rnd() * 100)
    bctx.fillStyle = `rgb(${grey} ${grey} ${grey} / .5)`
    bctx.fillRect(x, y, 2, 6)
  }
  for (let i = 0; i < 110; i += 1) {
    ctx.fillStyle = specks[Math.floor(rnd() * specks.length)]
    ctx.beginPath()
    ctx.arc(6 + rnd() * (size - 12), 6 + rnd() * (size - 12), 2 + rnd() * 2.5, 0, Math.PI * 2)
    ctx.fill()
  }
  const map = texture(c)
  const bump = texture(bc, false)
  for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(20, 20) }
  return { map, bump }
}

function snowTexture(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512
  const [c, ctx] = canvas(size, size)
  const [bc, bctx] = canvas(size, size)
  const img = ctx.createImageData(size, size)
  const bump = bctx.createImageData(size, size)
  const n = noise2(17)
  const rnd = random(3)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const v = n(x / 24, y / 24) * 0.6 + n(x / 6, y / 6) * 0.4
      const i = (y * size + x) * 4
      const sparkle = rnd() > 0.997 ? 30 : 0
      img.data[i] = 222 + v * 25 + sparkle
      img.data[i + 1] = 230 + v * 20 + sparkle
      img.data[i + 2] = 245 + v * 10
      img.data[i + 3] = 255
      bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = v * 255
      bump.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  bctx.putImageData(bump, 0, 0)
  const map = texture(c)
  const b = texture(bc, false)
  for (const t of [map, b]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(20, 20) }
  return { map, bump: b }
}

/** One snowy fir as a single geometry with three material groups: bark, needles, snow. */
export function firGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.08, 0.12, 1, 8).translate(0, 0.5, 0)
  const needles: THREE.BufferGeometry[] = []
  const snow: THREE.BufferGeometry[] = []
  const layers = 6
  for (let i = 0; i < layers; i += 1) {
    const t = i / (layers - 1)
    const radius = 1.25 * (1 - t * 0.8)
    const height = 1.3 - t * 0.5
    const y = 0.6 + t * 3.6
    needles.push(new THREE.ConeGeometry(radius, height, 11, 1, true).translate(0, y + height / 2, 0))
    snow.push(new THREE.ConeGeometry(radius * 0.72, height * 0.55, 11, 1, true).translate(0, y + height * 0.72, 0))
  }
  return mergeGeometries([trunk, mergeGeometries(needles), mergeGeometries(snow)], true)!
}

/** One broad-leaved tree with two material groups: bark and a round crown. */
export function leafyGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.1, 0.16, 1.9, 8).translate(0, 0.95, 0).toNonIndexed()
  const blobs: [number, number, number, number][] = [[0, 2.7, 0, 1.15], [0.75, 2.3, 0.2, 0.8], [-0.7, 2.35, 0.3, 0.8], [0.1, 2.25, -0.75, 0.8], [0.1, 3.5, 0.1, 0.75]]
  const crown = blobs.map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z))
  return mergeGeometries([trunk, mergeGeometries(crown)], true)!
}

/** Gives the broad-leaved trees the crowns of a season; without any they are not shown. */
export function colorCrowns(trees: THREE.InstancedMesh, crowns: string[]): void {
  trees.visible = crowns.length > 0
  if (!crowns.length) return
  const rnd = random(57)
  const color = new THREE.Color()
  for (let i = 0; i < trees.count; i += 1) trees.setColorAt(i, color.set(crowns[Math.floor(rnd() * crowns.length)]))
  if (trees.instanceColor) trees.instanceColor.needsUpdate = true
}

export interface Outdoor {
  group: THREE.Group
  sky: THREE.Mesh
  moon: THREE.Object3D
  sun: THREE.Object3D
  cabinGlow: THREE.PointLight
  cabinWindows: THREE.MeshBasicMaterial
  /** Materials that change with the season. */
  seasonal: THREE.Material[]
  setLandscape(season: Season): void
}

export function buildOutdoor(): Outdoor {
  const group = new THREE.Group()
  const ox = HALF + WINDOW.depth

  // Rolling ground.
  const ground = new THREE.PlaneGeometry(90, 90, 90, 90)
  const n = noise2(23)
  const pos = ground.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i), y = pos.getY(i)
    const dist = Math.hypot(x + 45, y)
    pos.setZ(i, (n(x / 9 + 50, y / 9 + 50) - 0.5) * 2.2 * Math.min(1, dist / 12))
  }
  ground.computeVertexNormals()
  const groundMat = new THREE.MeshStandardMaterial({ bumpScale: 0.4, roughness: 0.85, fog: false })
  const groundMesh = new THREE.Mesh(ground, groundMat)
  groundMesh.rotation.x = -Math.PI / 2
  groundMesh.position.set(ox + 45, GROUND_Y, WINDOW.z)
  groundMesh.receiveShadow = true
  group.add(groundMesh)

  // Firs scattered at different distances.
  const fir = firGeometry()
  const bark = new THREE.MeshStandardMaterial({ color: '#3b2a1e', roughness: 1, fog: false })
  const needles = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, fog: false })
  const needleTips = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, fog: false })
  const rnd = random(77)
  const count = 70
  const trees = new THREE.InstancedMesh(fir, [bark, needles, needleTips], count)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const groundAt = (x: number, z: number) => GROUND_Y + (n((x - ox - 45) / 9 + 50, -(z - WINDOW.z) / 9 + 50) - 0.5) * 2.2 * Math.min(1, Math.hypot(x - ox, z - WINDOW.z) / 12)
  let placed = 0
  for (let i = 0; i < 400 && placed < count; i += 1) {
    const x = 3 + rnd() * 40
    const z = WINDOW.z + (rnd() - 0.5) * 70
    // Keep a clearing right in front of the window.
    if (x < 9 && Math.abs(z - WINDOW.z) < 3) continue
    const s = 0.7 + rnd() * 0.9
    const groundY = groundAt(x, z)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2)
    m.compose(new THREE.Vector3(x + ox, groundY - 0.1, z), q, new THREE.Vector3(s, s * (0.9 + rnd() * 0.3), s))
    trees.setMatrixAt(placed, m)
    placed += 1
  }
  trees.count = placed
  trees.castShadow = true
  trees.receiveShadow = true
  group.add(trees)

  // Broad-leaved trees between them, except in winter.
  const leafy = new THREE.InstancedMesh(leafyGeometry(), [bark, new THREE.MeshStandardMaterial({ roughness: 0.95, fog: false })], 26)
  const leafyRnd = random(78)
  for (let i = 0; i < leafy.count; i += 1) {
    const x = 7 + leafyRnd() * 32
    // To the left and right near the window, so the view into the distance stays open.
    const side = leafyRnd() < 0.5 ? -1 : 1
    const z = WINDOW.z + side * (Math.max(0, 4.5 - x * 0.1) + leafyRnd() * (4 + x * 0.6))
    const s = 0.7 + leafyRnd() * 0.6
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), leafyRnd() * Math.PI * 2)
    m.compose(new THREE.Vector3(x + ox, groundAt(x, z) - 0.1, z), q, new THREE.Vector3(s, s, s))
    leafy.setMatrixAt(i, m)
  }
  leafy.receiveShadow = true
  group.add(leafy)

  // A cabin with a warm window in the distance.
  const cabin = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: '#4a3324', roughness: 0.9, fog: false })
  const roofMat = new THREE.MeshStandardMaterial({ roughness: 0.8, fog: false })
  const body = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 4), wood)
  body.position.y = 1
  cabin.add(body)
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, 2.6, 1.6, 4, 1), roofMat)
  roof.rotation.y = Math.PI / 4
  roof.scale.set(1, 1, 1.4)
  roof.position.y = 2.8
  cabin.add(roof)
  const light = new THREE.MeshBasicMaterial({ color: '#ffb85c', fog: false })
  for (const z of [-0.8, 0.8]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.5), light)
    win.rotation.y = -Math.PI / 2
    win.position.set(-1.51, 1.1, z)
    win.userData.keep = true
    cabin.add(win)
  }
  const glow = new THREE.PointLight('#ffae5a', 6, 8, 2)
  glow.position.set(-2.5, 1.2, 0)
  cabin.add(glow)
  cabin.position.set(ox + 19, GROUND_Y - 0.2, WINDOW.z - 7)
  cabin.rotation.y = 0.3
  group.add(cabin)

  // Everything so far is also seen from the flight to the chalet; the backdrops below are flat and are not.
  group.traverse((o) => o.layers.enable(OUTSIDE_LAYER))

  // Mountains and sky far away, only for the view through the window.
  const mountainMat = new THREE.MeshBasicMaterial({ transparent: true, fog: false })
  const mountains = new THREE.Mesh(new THREE.PlaneGeometry(220, 55), mountainMat)
  mountains.rotation.y = -Math.PI / 2
  mountains.position.set(ox + 70, GROUND_Y + 18, WINDOW.z)
  mountains.userData.keep = true
  group.add(mountains)

  const sky = new THREE.Mesh(new THREE.PlaneGeometry(320, 140), new THREE.MeshBasicMaterial({ map: nightSky('snow'), fog: false, depthWrite: false }))
  sky.rotation.y = -Math.PI / 2
  sky.position.set(ox + 90, GROUND_Y + 40, WINDOW.z)
  sky.userData.keep = true
  sky.renderOrder = -1
  group.add(sky)

  // Moon with a soft halo.
  const moon = new THREE.Group()
  const disc = new THREE.Mesh(new THREE.SphereGeometry(1.6, 32, 16), new THREE.MeshBasicMaterial({ color: '#fbf3da', fog: false }))
  disc.userData.keep = true
  moon.add(disc)
  const haloCanvas = canvas(128, 128)
  const hg = haloCanvas[1].createRadialGradient(64, 64, 0, 64, 64, 64)
  hg.addColorStop(0, 'rgb(255 248 225 / .55)'); hg.addColorStop(0.35, 'rgb(220 230 255 / .18)'); hg.addColorStop(1, 'rgb(220 230 255 / 0)')
  haloCanvas[1].fillStyle = hg
  haloCanvas[1].fillRect(0, 0, 128, 128)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture(haloCanvas[0]), fog: false, depthWrite: false, transparent: true }))
  halo.scale.set(16, 16, 1)
  moon.add(halo)
  moon.position.set(ox + 80, GROUND_Y + 17, WINDOW.z - 34)
  group.add(moon)

  // Sun for the sunny weather, hidden otherwise.
  const sun = new THREE.Group()
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 16), new THREE.MeshBasicMaterial({ color: '#fffbe8', fog: false }))
  sunDisc.userData.keep = true
  sun.add(sunDisc)
  const sunCanvas = canvas(128, 128)
  const sg = sunCanvas[1].createRadialGradient(64, 64, 0, 64, 64, 64)
  sg.addColorStop(0, 'rgb(255 250 220 / .9)'); sg.addColorStop(0.3, 'rgb(255 236 180 / .35)'); sg.addColorStop(1, 'rgb(255 236 180 / 0)')
  sunCanvas[1].fillStyle = sg
  sunCanvas[1].fillRect(0, 0, 128, 128)
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture(sunCanvas[0]), fog: false, depthWrite: false, transparent: true }))
  sunGlow.scale.set(26, 26, 1)
  sun.add(sunGlow)
  sun.position.set(ox + 80, GROUND_Y + 24, WINDOW.z - 30)
  sun.visible = false
  group.add(sun)

  let shown: Season | null = null
  const setLandscape = (season: Season) => {
    if (season === shown) return
    shown = season
    const landscape = LANDSCAPES[season]
    const { map, bump } = groundTexture(landscape)
    restyle(groundMat, { color: '#ffffff', map, bumpMap: bump })
    restyle(needles, { color: landscape.needles })
    restyle(needleTips, { color: landscape.needleTips })
    restyle(roofMat, { color: landscape.cabinRoof })
    colorCrowns(leafy, landscape.crowns)
    mountainMat.map?.dispose()
    mountainMat.map = mountainTexture(landscape)
    mountainMat.needsUpdate = true
  }

  return { group, sky, moon, sun, cabinGlow: glow, cabinWindows: light, seasonal: [groundMat, roofMat], setLandscape }
}
