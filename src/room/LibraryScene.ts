import * as THREE from 'three'
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js'
import type { LibraryBook, Shelf } from '../types'
import { LAMP_INTENSITY, MAT, SPOT_LAMPS, buildRoom, buildShelves, type RoomParts, type ShelfStructure } from './furniture'
import { BOARD_Y, CORRIDOR_WIDTH, LOOP_PERIOD, LOOP_UNITS, lampWindow, lampZ, loopShift, loopStartUnits, ENTRANCE_DEPTH, ENTRANCE_WIDTH, SHELF_DEPTH, START, TABLE, TABLE_SPOTS, USER_ROWS, bookSize, computeLayout, shelfToWorld, type BookTarget, type Layout, type ShelfSlot } from './layout'
import { daySky, nightSky } from './outdoor'
import { flakeTexture, plaqueTexture, spineTexture } from './textures'
import { ROOM_THEMES, applyMaterials, applyTheme, forgetToon, type RoomTheme, type RoomThemeId } from './themes'
import { FrameWatch, QUALITY, initialQuality, storeQuality, storedQuality, type Quality } from './quality'

export type Weather = 'snow' | 'sunny' | 'rain' | 'clear'

export interface SceneBook {
  book: LibraryBook
  color: string
  languageCode: string | null
  faded: boolean
}

export interface SceneCallbacks {
  onOpenBook: (id: string) => void
  /** The tapped book has arrived in front of the camera and can be shown open. */
  onBookPresented: (id: string) => void
  onEditShelf: (id: string) => void
  onHover: (label: string | null, x: number, y: number) => void
  /** The door was opened: the visitor leaves the library. */
  onLeave: () => void
}

interface BookEntity {
  mesh: THREE.Mesh
  key: string
  from: THREE.Vector3
  to: THREE.Vector3
  fromRot: THREE.Euler
  toRot: THREE.Euler
  t: number
  delay: number
  lift: number
  /** Start orientation of a flight; quaternions handle books that were held at any angle. */
  fromQuat: THREE.Quaternion
}

interface PlaqueEntity { mesh: THREE.Mesh; key: string }

const EYE = 1.6
const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
}

function angleLerp(a: number, b: number, t: number): number {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
}

export class LibraryScene {
  private renderer: THREE.WebGLRenderer
  private outline: OutlineEffect
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(62, 1, 0.05, 250)
  private container: HTMLElement
  private callbacks: SceneCallbacks
  private theme: RoomTheme = ROOM_THEMES.comic
  private hemi: THREE.HemisphereLight
  private room: RoomParts
  private shelves: ShelfStructure | null = null
  private shelvesKey = ''
  private books = new Map<string, BookEntity>()
  private plaques = new Map<string, PlaqueEntity>()
  private particles: THREE.Points
  private weather: Weather = 'snow'
  private layout: Layout | null = null
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2()
  private hovered: THREE.Object3D | null = null
  private yaw = 0
  private pitch = -0.06
  private goal: { pos: THREE.Vector3; yaw?: number; pitch?: number } | null = null
  /** First shelf unit of the repeating part of the corridor. */
  private loopStart = LOOP_UNITS
  /** Periods the camera has been moved back while walking deep into the corridor. */
  private loopPeriods = 0
  /** Seconds until the visitor is through the open door, or null while it is closed. */
  private leaving: number | null = null
  private doorLabel = ''
  private keys = new Set<string>()
  /** Fingers (and the mouse) on the canvas, for walking with two fingers. */
  private touches = new Map<number, { x: number; y: number }>()
  /** Distance between two fingers while walking with them, otherwise null. */
  private pinch: number | null = null
  private drag: { x: number; y: number; moved: boolean; id: number } | null = null
  private timer = new THREE.Timer()
  private quality: Quality
  private frameWatch = new FrameWatch()
  private frame = 0
  private initialised = false
  private resizeObserver: ResizeObserver
  private presented: { id: string; t: number; from: THREE.Vector3; fromQuat: THREE.Quaternion; arrived: boolean } | null = null

  constructor(container: HTMLElement, callbacks: SceneCallbacks, themeId: RoomThemeId) {
    this.container = container
    this.callbacks = callbacks
    this.quality = storedQuality() ?? initialQuality({
      cores: navigator.hardwareConcurrency || undefined,
      memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
      touch: matchMedia('(pointer: coarse)').matches,
    })
    // Edge smoothing is set once; weaker devices go without it from the start.
    this.renderer = new THREE.WebGLRenderer({ antialias: this.quality === 0, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.applyRendererQuality()
    this.outline = new OutlineEffect(this.renderer, { defaultThickness: 0.0028, defaultColor: [0.12, 0.08, 0.06] })
    container.appendChild(this.renderer.domElement)
    this.renderer.domElement.tabIndex = 0

    this.hemi = new THREE.HemisphereLight('#ffe7c4', '#3a2618', 0.3)
    this.scene.add(this.hemi)

    this.room = buildRoom()
    this.scene.add(this.room.group)

    const b = this.room.weatherBox
    const count = 320
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = b.minX + Math.random() * (b.maxX - b.minX)
      positions[i * 3 + 1] = b.minY + Math.random() * (b.maxY - b.minY)
      positions[i * 3 + 2] = b.minZ + Math.random() * (b.maxZ - b.minZ)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    this.particles = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.03, map: flakeTexture(), transparent: true, depthWrite: false, fog: false }))
    this.scene.add(this.particles)
    this.setWeather('snow')

    this.camera.rotation.order = 'YXZ'
    this.camera.position.set(START.x, EYE, START.z)
    this.setTheme(themeId)

    this.applyShadowQuality()
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
    this.bindInput()
    // A hidden tab pauses the timer, so the first frame back is not one long step.
    this.timer.connect(document)
    this.loop()
  }

  // ---------- public API ----------

  setTheme(id: RoomThemeId): void {
    this.theme = ROOM_THEMES[id] ?? ROOM_THEMES.comic
    this.renderer.toneMappingExposure = this.theme.exposure
    this.scene.fog = new THREE.FogExp2(this.theme.fogColor, this.theme.fogDensity)
    this.scene.background = new THREE.Color(this.theme.fogColor)
    this.applyDaylight()
    applyTheme(this.scene, this.theme)
  }

  update(books: SceneBook[], shelves: Shelf[], labels: Map<string, string>): void {
    const layout = computeLayout(shelves, books.map((b) => b.book))
    this.layout = layout
    this.loopStart = loopStartUnits(layout.used)

    const key = `${layout.used.left}|${layout.used.right}`
    if (key !== this.shelvesKey) {
      if (this.shelves) {
        this.scene.remove(this.shelves.group)
        this.shelves.dispose()
      }
      this.shelves = buildShelves(layout)
      this.scene.add(this.shelves.group)
      applyTheme(this.shelves.group, this.theme)
      this.shelvesKey = key
    }

    const seenShelves = new Set<string>()
    for (const slot of layout.shelves) {
      seenShelves.add(slot.id)
      this.syncPlaque(slot, labels.get(slot.id) ?? '')
    }
    for (const [id, plaque] of this.plaques) {
      if (!seenShelves.has(id)) {
        this.disposePlaque(plaque)
        this.plaques.delete(id)
      }
    }

    const seenBooks = new Set<string>()
    for (const item of books) {
      const target = layout.books.get(item.book.id)
      if (!target) continue
      seenBooks.add(item.book.id)
      this.syncBook(item, target)
    }
    for (const [id, entity] of this.books) {
      if (!seenBooks.has(id)) {
        this.disposeBook(entity)
        this.books.delete(id)
      }
    }
    this.initialised = true
  }

  setWeather(weather: Weather): void {
    this.weather = weather
    const material = this.room.sky.material as THREE.MeshBasicMaterial
    material.map?.dispose()
    material.map = weather === 'sunny' ? daySky() : nightSky(weather)
    material.needsUpdate = true
    this.room.moon.visible = weather === 'snow' || weather === 'clear'
    this.room.sun.visible = weather === 'sunny'
    this.particles.visible = weather === 'snow' || weather === 'rain'
    const pm = this.particles.material as THREE.PointsMaterial
    pm.size = weather === 'rain' ? 0.018 : 0.03
    pm.color.set(weather === 'rain' ? '#9fb6cc' : '#ffffff')
    this.applyDaylight()
  }

  /** Sunny days light the room through the window; at night the lamps carry it. */
  private applyDaylight(): void {
    const day = this.weather === 'sunny'
    const light = this.room.windowLight
    light.color.set(day ? '#ffe7b8' : '#a9bdf0')
    light.intensity = day ? 4.2 : 1.4
    this.hemi.color.set(day ? '#e8f1ff' : '#ffe7c4')
    this.hemi.intensity = this.theme.ambient * (day ? 2.2 : 1)
    this.room.cabinGlow.visible = !day
    this.room.cabinWindows.color.set(day ? '#3b3f48' : '#ffb85c')
  }

  /** Takes a book out of its shelf and brings it up in front of the camera. */
  presentBook(id: string): void {
    const entity = this.books.get(id)
    if (!entity) return
    if (this.presented && this.presented.id !== id) this.releaseBook()
    this.goal = null
    this.keys.clear()
    this.setHover(null, 0, 0)
    this.presented = { id, t: reducedMotion ? 1 : 0, from: entity.mesh.position.clone(), fromQuat: entity.mesh.quaternion.clone(), arrived: false }
  }

  /** Hides the held book while the opened book is shown over the scene. */
  setPresentedHidden(hidden: boolean): void {
    const entity = this.presented && this.books.get(this.presented.id)
    if (entity) entity.mesh.visible = !hidden
  }

  /** Lets the held book fly back to wherever it now belongs. */
  releaseBook(): void {
    if (!this.presented) return
    const entity = this.books.get(this.presented.id)
    this.presented = null
    if (!entity) return
    entity.mesh.visible = true
    entity.from.copy(entity.mesh.position)
    entity.fromQuat.copy(entity.mesh.quaternion)
    entity.t = reducedMotion ? 1 : 0
    entity.delay = 0
  }

  /** Walks to the reading corner and looks at the table by the armchair. */
  lookAtTable(): void {
    const pos = new THREE.Vector3(0.2, EYE, 4.6)
    const yaw = Math.atan2(-(TABLE.x - pos.x), -(TABLE.z - pos.z))
    const pitch = -Math.atan2(EYE - TABLE.top, Math.hypot(TABLE.x - pos.x, TABLE.z - pos.z))
    this.leaveLoop()
    this.goal = { pos, yaw, pitch }
  }

  /** Text shown when hovering the door. */
  setDoorLabel(label: string): void {
    this.doorLabel = label
  }

  /** Opens the door, steps towards it and then lets the visitor out. */
  openDoor(): void {
    if (this.leaving !== null) return
    this.leaveLoop()
    this.leaving = reducedMotion ? 0.2 : 1.6
    this.goal = { pos: new THREE.Vector3(0.4, EYE, ENTRANCE_DEPTH - 1.1), yaw: Math.PI, pitch: 0 }
  }

  goToEntrance(): void {
    this.leaveLoop()
    this.goal = { pos: new THREE.Vector3(START.x, EYE, START.z), yaw: 0, pitch: -0.06 }
  }

  goToShelf(id: string): void {
    const slot = this.layout?.shelves.find((s) => s.id === id)
    if (!slot) return
    const x = slot.wall === 'left' ? 0.85 : -0.85
    this.leaveLoop()
    this.goal = { pos: this.clampPosition(new THREE.Vector3(x, EYE, slot.z)), yaw: slot.wall === 'left' ? Math.PI / 2 : -Math.PI / 2, pitch: -0.05 }
  }

  dispose(): void {
    cancelAnimationFrame(this.frame)
    this.timer.dispose()
    this.resizeObserver.disconnect()
    this.unbindInput()
    this.shelves?.dispose()
    for (const b of this.books.values()) this.disposeBook(b)
    for (const p of this.plaques.values()) this.disposePlaque(p)
    this.disposeScene()
    this.renderer.dispose()
    // Browsers keep only a few WebGL contexts; without this each visit to the room would hold on to one.
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  /** Frees what the room, sky and weather hold on the GPU (both the realistic and the comic materials). */
  private disposeScene(): void {
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    const addMaterials = (value: unknown) => {
      for (const m of [value].flat()) if (m instanceof THREE.Material) materials.add(m)
    }
    this.scene.traverse((object) => {
      const mesh = object as Partial<THREE.Mesh>
      if (mesh.geometry instanceof THREE.BufferGeometry) geometries.add(mesh.geometry)
      addMaterials(mesh.material)
      addMaterials(object.userData.std)
      if (object instanceof THREE.Light) object.dispose()
    })
    for (const g of geometries) g.dispose()
    for (const m of materials) {
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose()
      forgetToon(m)
      m.dispose()
    }
  }

  // ---------- syncing ----------

  private syncPlaque(slot: ShelfSlot, label: string): void {
    const key = `${label}|${slot.wall}|${slot.start}|${slot.width}`
    const existing = this.plaques.get(slot.id)
    if (existing?.key === key) return
    if (existing) this.disposePlaque(existing)
    const material = new THREE.MeshStandardMaterial({ map: plaqueTexture(label), metalness: 0.6, roughness: 0.35 })
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.094, 0.008), material)
    // On the board above the user's rows, in the middle of the shelf.
    const y = BOARD_Y[USER_ROWS[USER_ROWS.length - 1] + 1] + 0.065
    const w = shelfToWorld(slot, 0, SHELF_DEPTH / 2 + 0.006)
    mesh.position.set(w.x, y, w.z)
    mesh.rotation.y = slot.rotY
    mesh.castShadow = true
    mesh.userData = { shelfId: slot.id, label, std: material }
    applyMaterials(mesh, this.theme)
    this.scene.add(mesh)
    this.plaques.set(slot.id, { mesh, key })
  }

  private bookMaterials(item: SceneBook): THREE.MeshStandardMaterial[] {
    const cover = new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.75 })
    const spine = new THREE.MeshStandardMaterial({ map: spineTexture(item.book.title, item.color, item.languageCode, item.book.status), roughness: 0.7 })
    return [cover, cover, MAT.pages, MAT.pages, spine, cover]
  }

  private syncBook(item: SceneBook, target: BookTarget): void {
    const { book } = item
    const key = `${book.title}|${item.color}|${item.languageCode}|${book.status}`
    let entity = this.books.get(book.id)
    if (!entity) {
      const size = bookSize(book)
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.thickness, size.height, size.depth), this.bookMaterials(item))
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.userData = { bookId: book.id, label: `${book.title}${book.authors[0] ? ` – ${book.authors[0]}` : ''}`, std: mesh.material }
      const pos = new THREE.Vector3(target.x, target.y, target.z)
      const rot = new THREE.Euler(0, target.rotY, target.lying ? Math.PI / 2 : 0, 'YXZ')
      entity = { mesh, key, from: pos.clone(), to: pos.clone(), fromRot: rot.clone(), toRot: rot.clone(), t: 1, delay: 0, lift: 0, fromQuat: new THREE.Quaternion().setFromEuler(rot) }
      if (this.initialised && !reducedMotion) {
        entity.from.set(target.x, target.y + 0.8, target.z)
        entity.t = 0
      }
      mesh.position.copy(entity.t < 1 ? entity.from : pos)
      mesh.rotation.copy(rot)
      this.books.set(book.id, entity)
      this.scene.add(mesh)
    } else if (entity.key !== key) {
      this.disposeBookMaterials(entity.mesh)
      entity.mesh.userData.std = this.bookMaterials(item)
      entity.key = key
    }

    const std = entity.mesh.userData.std as THREE.MeshStandardMaterial[]
    for (const m of new Set(std)) {
      if (m === MAT.pages) continue
      forgetToon(m)
      m.transparent = item.faded
      m.opacity = item.faded ? 0.18 : 1
    }
    applyMaterials(entity.mesh, this.theme)

    const moved = entity.to.distanceTo(new THREE.Vector3(target.x, target.y, target.z)) > 0.002
      || Math.abs(Math.sin(entity.toRot.y - target.rotY)) > 0.001
      || (entity.toRot.z !== 0) !== target.lying
    if (moved) {
      entity.from.copy(entity.mesh.position)
      entity.fromRot.copy(entity.mesh.rotation)
      entity.fromQuat.copy(entity.mesh.quaternion)
      entity.to.set(target.x, target.y, target.z)
      entity.toRot.set(0, target.rotY, target.lying ? Math.PI / 2 : 0)
      entity.t = reducedMotion ? 1 : 0
      entity.delay = Math.random() * 0.25
    }
  }

  // ---------- input ----------

  private onPointerDown = (e: PointerEvent) => {
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.renderer.domElement.setPointerCapture(e.pointerId)
    // A second finger turns looking around into walking: spread the fingers to go forward, pinch to go back.
    if (this.touches.size === 2) {
      this.drag = null
      this.pinch = this.fingerDistance()
      return
    }
    if (this.pinch === null) this.drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }
  }

  private fingerDistance(): number {
    const [a, b] = [...this.touches.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.pinch !== null) {
      if (this.touches.size < 2) return
      const distance = this.fingerDistance()
      this.walk((distance - this.pinch) * 0.012)
      this.pinch = distance
      return
    }
    if (this.drag && this.drag.id === e.pointerId) {
      const dx = e.clientX - this.drag.x
      const dy = e.clientY - this.drag.y
      if (!this.drag.moved && Math.hypot(dx, dy) > 6) this.drag.moved = true
      if (this.drag.moved) {
        this.yaw += dx * 0.004
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.003, -1.0, 0.8)
        this.drag.x = e.clientX
        this.drag.y = e.clientY
        if (this.goal) this.goal = { pos: this.goal.pos }
      }
      return
    }
    // Fingers do not hover; a label would stay stuck where the finger was lifted.
    if (e.pointerType !== 'touch') this.hover(e)
  }

  private onPointerUp = (e: PointerEvent) => {
    this.touches.delete(e.pointerId)
    if (this.pinch !== null) {
      // Walking ends with the last finger; no tap is counted for it.
      if (this.touches.size === 0) this.pinch = null
      return
    }
    const drag = this.drag
    this.drag = null
    if (!drag || drag.moved) return
    const hit = this.pick(e)
    if (!hit) return
    const data = hit.object.userData
    if (data.bookId) {
      this.presentBook(data.bookId)
      this.callbacks.onOpenBook(data.bookId)
    }
    else if (data.shelfId) this.callbacks.onEditShelf(data.shelfId)
    else if (data.door) this.openDoor()
    else if (hit.object === this.room.floor) this.goal = { pos: this.clampPosition(new THREE.Vector3(hit.point.x, EYE, hit.point.z)) }
  }

  private onPointerLeave = () => this.setHover(null, 0, 0)

  private onPointerCancel = (e: PointerEvent) => {
    this.touches.delete(e.pointerId)
    if (this.touches.size === 0) this.pinch = null
    if (this.drag?.id === e.pointerId) this.drag = null
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    this.walk(-e.deltaY * 0.004)
  }

  /** Steps forward (or back, when negative) in the direction the camera looks. */
  private walk(distance: number): void {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    const from = this.goal?.pos ?? this.camera.position
    this.goal = { pos: this.clampPosition(from.clone().addScaledVector(forward, distance)) }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) {
      e.preventDefault()
      this.keys.add(e.key.toLowerCase())
      this.goal = null
    }
  }

  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase())
  private onBlur = () => this.keys.clear()

  private bindInput(): void {
    const el = this.renderer.domElement
    el.style.touchAction = 'none'
    el.addEventListener('pointerdown', this.onPointerDown)
    el.addEventListener('pointermove', this.onPointerMove)
    el.addEventListener('pointerup', this.onPointerUp)
    el.addEventListener('pointerleave', this.onPointerLeave)
    el.addEventListener('pointercancel', this.onPointerCancel)
    el.addEventListener('wheel', this.onWheel, { passive: false })
    el.addEventListener('keydown', this.onKeyDown)
    el.addEventListener('keyup', this.onKeyUp)
    el.addEventListener('blur', this.onBlur)
  }

  private unbindInput(): void {
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this.onPointerDown)
    el.removeEventListener('pointermove', this.onPointerMove)
    el.removeEventListener('pointerup', this.onPointerUp)
    el.removeEventListener('pointerleave', this.onPointerLeave)
    el.removeEventListener('pointercancel', this.onPointerCancel)
    el.removeEventListener('wheel', this.onWheel)
    el.removeEventListener('keydown', this.onKeyDown)
    el.removeEventListener('keyup', this.onKeyUp)
    el.removeEventListener('blur', this.onBlur)
  }

  private pick(e: PointerEvent): THREE.Intersection | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    this.raycaster.far = 14
    const targets: THREE.Object3D[] = [this.room.floor]
    for (const b of this.books.values()) targets.push(b.mesh)
    for (const p of this.plaques.values()) targets.push(p.mesh)
    this.room.door.traverse((o) => { if (o.userData.door) targets.push(o) })
    const hits = this.raycaster.intersectObjects(targets, false)
    return hits[0] ?? null
  }

  private hover(e: PointerEvent): void {
    const hit = this.pick(e)
    const data = hit?.object.userData
    const object = hit && (data?.bookId || data?.shelfId || data?.door) ? hit.object : null
    const label = data?.door ? this.doorLabel : (object?.userData.label as string | undefined)
    this.setHover(object, e.clientX, e.clientY, object ? label || null : null)
  }

  private setHover(object: THREE.Object3D | null, x: number, y: number, label: string | null = null): void {
    this.hovered = object
    this.renderer.domElement.style.cursor = object ? 'pointer' : 'grab'
    this.callbacks.onHover(label, x, y)
  }

  private clampPosition(p: THREE.Vector3): THREE.Vector3 {
    const half = CORRIDOR_WIDTH / 2
    const limit = p.z < 0.3 ? half - SHELF_DEPTH - 0.32 : ENTRANCE_WIDTH / 2 - 0.45
    p.x = THREE.MathUtils.clamp(p.x, -limit, limit)
    // No limit down the corridor: it never ends (see keepInLoop).
    p.z = Math.min(p.z, ENTRANCE_DEPTH - 0.4)
    p.y = EYE
    return p
  }

  /**
   * Before walking to a fixed place (entrance, a shelf): forget the periods walked, which moves the camera
   * that far towards the entrance without any visible change. Otherwise the walk would take ages.
   */
  private leaveLoop(): void {
    this.loopPeriods = 0
  }

  /** Deep in the repeating corridor, moves by whole periods; the view stays exactly the same. */
  private keepInLoop(): void {
    const periods = loopShift(this.camera.position.z, this.loopStart, this.loopPeriods)
    if (!periods) return
    this.loopPeriods += periods
    this.camera.position.z += periods * LOOP_PERIOD
    if (this.goal) this.goal.pos.z += periods * LOOP_PERIOD
  }

  /**
   * Moves the lamp lights to the lamps around the camera, fading them out with distance before they
   * reach the edge of the window. Lights are never hidden: that would change the light count.
   */
  private placeLampLights(): void {
    const z = this.camera.position.z
    const lights = this.room.lampLights
    for (const [lamp, light] of lampWindow(z, SPOT_LAMPS, lights.length)) {
      const lampAt = lampZ(lamp)
      const fade = 1 - THREE.MathUtils.smoothstep(Math.abs(lampAt - z), 10, 15)
      lights[light].position.z = lampAt
      lights[light].intensity = LAMP_INTENSITY * fade
    }
  }

  private applyRendererQuality(): void {
    const settings = QUALITY[this.quality]
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.maxPixelRatio))
    this.renderer.shadowMap.enabled = settings.shadows
    // three.js dropped PCFSoftShadowMap; PCFShadowMap filters the edges softly on its own.
    this.renderer.shadowMap.type = THREE.PCFShadowMap
  }

  /** Shadow map sizes; materials are rebuilt because shadows on or off changes their shaders. */
  private applyShadowQuality(): void {
    const size = QUALITY[this.quality].shadowMapSize
    this.scene.traverse((o) => {
      const shadow = o instanceof THREE.SpotLight || o instanceof THREE.PointLight || o instanceof THREE.DirectionalLight ? o.shadow : null
      if (shadow && shadow.mapSize.x !== size) {
        shadow.mapSize.set(size, size)
        shadow.map?.dispose()
        shadow.map = null
      }
      if (o instanceof THREE.Mesh) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true
      }
    })
  }

  /** The room stutters: one level less, remembered for the next visit. */
  private stepDown(): void {
    if (this.quality === 2) return
    this.quality = (this.quality + 1) as Quality
    storeQuality(this.quality)
    this.applyRendererQuality()
    this.applyShadowQuality()
    this.resize()
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.container
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  // ---------- animation ----------

  private loop = (timestamp?: number) => {
    this.frame = requestAnimationFrame(this.loop)
    this.timer.update(timestamp)
    const elapsed = this.timer.getDelta()
    if (this.quality < 2 && this.frameWatch.add(elapsed)) this.stepDown()
    const dt = Math.min(elapsed, 0.05)
    this.step(dt, this.timer.getElapsed())
    if (this.theme.outline) this.outline.render(this.scene, this.camera)
    else this.renderer.render(this.scene, this.camera)
  }

  private step(dt: number, time: number): void {
    const k = this.keys
    if (k.size) {
      const turn = (k.has('arrowleft') || k.has('q') ? 1 : 0) - (k.has('arrowright') || k.has('e') ? 1 : 0)
      this.yaw += turn * dt * 1.8
      const forward = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
      const strafe = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0)
      const dir = new THREE.Vector3(-Math.sin(this.yaw) * forward + Math.cos(this.yaw) * strafe, 0, -Math.cos(this.yaw) * forward - Math.sin(this.yaw) * strafe)
      if (dir.lengthSq() > 0) this.camera.position.addScaledVector(dir.normalize(), dt * 2.2)
      this.clampPosition(this.camera.position)
    }

    if (this.goal) {
      const f = reducedMotion ? 1 : 1 - Math.exp(-dt * 3.5)
      this.camera.position.lerp(this.goal.pos, f)
      if (this.goal.yaw !== undefined) this.yaw = angleLerp(this.yaw, this.goal.yaw, f)
      if (this.goal.pitch !== undefined) this.pitch = THREE.MathUtils.lerp(this.pitch, this.goal.pitch, f)
      if (this.camera.position.distanceTo(this.goal.pos) < 0.01 && (this.goal.yaw === undefined || Math.abs(Math.sin(this.yaw - this.goal.yaw)) < 0.005)) this.goal = null
    }
    this.camera.rotation.set(this.pitch, this.yaw, 0)
    this.keepInLoop()
    this.placeLampLights()

    this.camera.updateMatrixWorld()
    const held = this.presented
    for (const b of this.books.values()) {
      if (held && b.mesh.userData.bookId === held.id) {
        this.stepPresented(held, b, dt)
        continue
      }
      b.lift = THREE.MathUtils.lerp(b.lift, this.hovered === b.mesh ? 1 : 0, 1 - Math.exp(-dt * 12))
      if (b.t < 1) {
        if (b.delay > 0) { b.delay -= dt; continue }
        b.t = Math.min(1, b.t + dt / 1.3)
        const e = ease(b.t)
        const arc = Math.sin(Math.PI * e) * Math.min(1.2, 0.25 + b.from.distanceTo(b.to) * 0.2)
        b.mesh.position.lerpVectors(b.from, b.to, e)
        b.mesh.position.y += arc
        const toQuat = new THREE.Quaternion().setFromEuler(b.toRot)
        b.mesh.quaternion.slerpQuaternions(b.fromQuat, toQuat, e)
        // A little spin on the way.
        b.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(Math.PI * e) * 0.5))
      } else {
        const out = 0.07 * b.lift
        b.mesh.position.set(b.to.x + Math.sin(b.toRot.y) * out, b.to.y + (b.toRot.z ? out * 0.5 : 0), b.to.z + Math.cos(b.toRot.y) * out)
        b.mesh.rotation.copy(b.toRot)
      }
    }

    if (this.leaving !== null) {
      const door = this.room.door
      door.rotation.y = reducedMotion ? -1.5 : THREE.MathUtils.lerp(door.rotation.y, -1.5, 1 - Math.exp(-dt * 3))
      const before = this.leaving
      this.leaving -= dt
      if (before > 0 && this.leaving <= 0) this.callbacks.onLeave()
    }

    const body = this.room.cat.getObjectByName('body')
    if (body) body.scale.y = body.userData.baseY * (1 + Math.sin(time * 1.5) * 0.035)
    const tail = this.room.cat.getObjectByName('tail')
    if (tail) tail.rotation.y = tail.userData.baseRot + Math.sin(time * 0.7) * 0.04

    // Fire: flames lick quickly and unevenly; the light in the room flickers with them.
    const fire = this.room.fire
    // Overlapping waves at unrelated frequencies never line up, so the fire never looks like it repeats.
    const wave = (t: number, phase: number) =>
      Math.sin(t * 3.1 + phase) * 0.35 + Math.sin(t * 5.7 + phase * 1.7) * 0.3 + Math.sin(t * 9.3 + phase * 0.6) * 0.2 + Math.sin(t * 14.9 + phase * 2.3) * 0.15
    const glow = wave(time, 0) * 0.7 + Math.sin(time * 1.3) * 0.3
    const base = fire.light.userData.base as number
    fire.light.intensity = base * (1 + glow * 0.4)
    // A slightly wandering light makes the shadows in the room move like real firelight.
    const home = fire.light.userData.home as THREE.Vector3
    fire.light.position.set(home.x + Math.sin(time * 4.7) * 0.04, home.y + wave(time, 3) * 0.03, home.z)
    fire.embers.opacity = 0.8 + glow * 0.15
    for (const flame of fire.flames) {
      const d = flame.userData as { x: number; y: number; z: number; w: number; h: number; phase: number }
      const lick = wave(time, d.phase)
      flame.scale.set(d.w * (1 - lick * 0.1), d.h * (1 + lick * 0.3 + glow * 0.08), 1)
      flame.position.x = d.x + Math.sin(time * 3.7 + d.phase) * 0.015
      flame.material.opacity = 0.75 + lick * 0.15
    }

    this.room.steam.forEach((puff, i) => {
      const phase = (time * 0.35 + i / this.room.steam.length) % 1
      puff.position.y = 0.54 + phase * 0.3
      puff.position.x = TABLE_SPOTS.cup + Math.sin(time * 1.7 + i * 2) * 0.025 * phase
      ;(puff.material as THREE.MeshBasicMaterial).opacity = 0.28 * Math.sin(Math.PI * phase)
      puff.scale.setScalar(0.6 + phase * 1.6)
    })

    if (this.particles.visible) {
      const positions = this.particles.geometry.getAttribute('position') as THREE.BufferAttribute
      const b = this.room.weatherBox
      const speed = this.weather === 'rain' ? 3 : 0.3
      for (let i = 0; i < positions.count; i += 1) {
        let y = positions.getY(i) - speed * dt
        let z = positions.getZ(i) + (this.weather === 'snow' ? Math.sin(time * 0.8 + i) * 0.0015 : 0)
        if (y < b.minY) { y = b.maxY; z = b.minZ + Math.random() * (b.maxZ - b.minZ) }
        positions.setY(i, y)
        positions.setZ(i, z)
      }
      positions.needsUpdate = true
    }
  }

  /** Moves the held book to just in front of the camera, cover facing the viewer, spine on the left. */
  private stepPresented(held: NonNullable<LibraryScene['presented']>, b: BookEntity, dt: number): void {
    const target = new THREE.Vector3(0, -0.02, -0.42).applyMatrix4(this.camera.matrixWorld)
    const targetQuat = this.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2))
    held.t = Math.min(1, held.t + dt / 0.9)
    const e = ease(held.t)
    // First slide out of the shelf towards the corridor, then come up to the viewer.
    const pull = Math.min(1, held.t * 4)
    const out = new THREE.Vector3(0, 0, 0.18).applyQuaternion(held.fromQuat).multiplyScalar(ease(pull))
    b.mesh.position.lerpVectors(held.from.clone().add(out), target, e)
    b.mesh.quaternion.slerpQuaternions(held.fromQuat, targetQuat, e)
    if (held.t >= 1 && !held.arrived) {
      held.arrived = true
      this.callbacks.onBookPresented(held.id)
    }
  }

  // ---------- cleanup ----------

  private disposeBookMaterials(mesh: THREE.Mesh): void {
    for (const m of new Set(mesh.userData.std as THREE.MeshStandardMaterial[])) {
      if (m === MAT.pages) continue
      forgetToon(m)
      m.map?.dispose()
      m.dispose()
    }
  }

  private disposeBook(entity: BookEntity): void {
    this.scene.remove(entity.mesh)
    entity.mesh.geometry.dispose()
    this.disposeBookMaterials(entity.mesh)
  }

  private disposePlaque(plaque: PlaqueEntity): void {
    this.scene.remove(plaque.mesh)
    plaque.mesh.geometry.dispose()
    const m = plaque.mesh.userData.std as THREE.MeshStandardMaterial
    forgetToon(m)
    m.map?.dispose()
    m.dispose()
  }
}
