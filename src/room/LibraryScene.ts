import * as THREE from 'three'
import type { LibraryBook, Shelf } from '../types'
import { spineDirection } from '../library/languages'
import { BADGE_BOARD, LAMP_INTENSITY, MAT, SPOT_LAMPS, setRoomMaterials, buildRoom, buildShelves, drawBadgeBoard, type BoardBadge, type RoomParts, type ShelfStructure } from './furniture'
import { BOARD_THICKNESS, BOARD_Y, CORRIDOR_WIDTH, CRATE, LOOP_PERIOD, LOOP_UNITS, lampWindow, lampZ, loopShift, loopStartUnits, ENTRANCE_DEPTH, ENTRANCE_WIDTH, OUTSIDE_LAYER, SHELF_DEPTH, START, TABLE, TABLE_SPOTS, USER_ROWS, bookSize, computeLayout, shelfToWorld, UNIT_WIDTH, type BookTarget, type Layout, type ShelfSlot } from './layout'
import { daySky, nightSky } from './outdoor'
import { ENTRY_DURATION, beforeDoorOpens, chooseEntry, entryPose, type EntryKind, type EntryStart } from './entry'
import { buildExterior, type Exterior } from './exterior'
import { flakeTexture, ghostSpineTexture, inviteCardTexture, plaqueTexture, bookTexture } from './textures'
import { LANDSCAPES, landscapeFor, windowMistsOver, type Season } from './season'
import { ROOM_THEMES, type RoomTheme, type RoomThemeId } from './themes'
import { applyMatte, applyMatteTo, forgetMatte } from './matte'
import { ShadowCache } from './shadowCache'
import { leaningPose, leaningQuaternion } from './leaning'
import { mergeStatic } from './mergeStatic'
import { FrameWatch, LOWEST, QUALITY, QualityPilot, deviceHints, initialQuality, storeQuality, storedQuality, type Quality } from './quality'
import { CatNap, FrostedPane, partyHat } from './eggs'
import { bookGeometry } from './bookGeometry'
import { countTaps, dominoDuration, dominoLean } from '../eggs/eggs'

export type Weather = 'snow' | 'sunny' | 'rain' | 'clear'

export interface SceneBook {
  book: LibraryBook
  color: string
  languageCode: string | null
  faded: boolean
  /** New since the room was last open: it flies in from the visitor instead of standing there already. */
  arriving?: boolean
  /** Today is the day the book moved in, a year or more ago: it wears a party hat. */
  birthday?: boolean
}

/** A suggested book, shown leaning in the inviting empty shelf. */
export interface SceneSuggestion {
  id: string
  title: string
  language?: string
  label: string
  color: string
}

export interface SceneCallbacks {
  onOpenBook: (id: string) => void
  /** The tapped book has arrived in front of the camera and can be shown open. */
  onBookPresented: (id: string) => void
  onEditShelf: (id: string) => void
  onHover: (label: string | null, x: number, y: number) => void
  /** The door was opened: the visitor leaves the library. */
  onLeave: () => void
  /** The inviting empty shelf was tapped: the visitor wants to add a book. */
  onInvite: () => void
  /** The cat on the window sill was petted. */
  onPetCat: () => void
  /** The board of badges was tapped. */
  onBadges: () => void
  /** On 1 April the books stood on their heads, and a tap put them right again. */
  onRighted?: () => void
  /** The way in at the start is over: the visitor stands inside and can look around. */
  onEntered?: () => void
  /**
   * The device cannot show the room: 'slow' when it stutters even at the lowest level, 'lost' when the
   * browser took the graphics away (usually for lack of memory). The room stops drawing either way.
   */
  onTooSlow?: (reason: 'slow' | 'lost') => void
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
/** Seconds without input after which the room counts as quiet. */
const IDLE_AFTER = 2
/** Shortest time between two frames in a quiet room: 30 frames a second, a little early to catch the display's beat. */
const IDLE_FRAME = 1 / 30 - 0.004
/** Seconds at the start of the way in during which the room is loaded behind the view from outside. */
const WARM_UP = 0.3
/** Thickness of the side panels between shelf units (see furniture.ts). */
const SIDE_PANEL = 0.035
/** Where the place card stands in the empty unit, from its middle. */
const CARD_X = 0.1
/** The suggested book, and how far it leans from upright against the side panel. */
const SUGGESTION = { thickness: 0.035, height: 0.3, depth: 0.21, lean: 0.2 }

const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
}

function angleLerp(a: number, b: number, t: number): number {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
}

export class LibraryScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(62, 1, 0.05, 250)
  private container: HTMLElement
  private callbacks: SceneCallbacks
  private theme: RoomTheme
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
  /** Where the visitor walks to. With `fetch`, that book is taken out on arrival; any other walk drops it. */
  private goal: { pos: THREE.Vector3; yaw?: number; pitch?: number; fetch?: string } | null = null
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
  private pilot: QualityPilot
  private frameWatch = new FrameWatch()
  /** Every frame since the last measurement was drawn, none skipped. */
  private busy = true
  private shadowCache = new ShadowCache()
  /** Seconds since the last drawn frame, while frames are skipped. */
  private pending = 0
  /** Time (timer seconds) of the last input or other activity; a quiet room draws fewer frames. */
  private lastActive = 0
  private frame = 0
  /** Set once the room gave up on this device; it no longer draws. */
  private gaveUp = false
  /** The visitor came back after the room gave up in this visit: it stays, at the lowest level, without giving up again. */
  private stayAnyway: boolean
  private disposed = false
  private initialised = false
  private resizeObserver: ResizeObserver
  /** The inviting empty shelf: a card, glowing placeholder books and a plaque. */
  private invite: { group: THREE.Group; key: string; ghosts: THREE.MeshBasicMaterial[] } | null = null
  private inviteLabel = ''
  private invitePlaque = ''
  /** The suggested book, an entity like the shelved ones so it can be taken out and put back the same way. */
  private suggestion: { entity: BookEntity; id: string; key: string } | null = null
  private suggestionData: SceneSuggestion | null = null
  /** Pieces of decoration earned so far; each grows into the room when it arrives. */
  private decorLevel: number | null = null
  /** False until the rewards were first shown: those earned before the visit are simply there. */
  private rewardsShown = false
  /** Seconds since the cat was last petted, or null. */
  private petted: number | null = null
  /** The way in at the start while it plays, with the seconds played. */
  private entry: { kind: EntryKind; t: number } | null = null
  /** The chalet from outside, only while the visitor flies in. */
  private exterior: Exterior | null = null
  private presented: { id: string; t: number; from: THREE.Vector3; fromQuat: THREE.Quaternion; arrived: boolean; hidden: boolean } | null = null
  // ---------- easter eggs ----------
  private catNap: CatNap
  private frost = new FrostedPane()
  /** The pointer drawing on the frosted window, if any. */
  private drawing: number | null = null
  /** Times of recent taps on the shelves; five quick ones knock the books over like dominoes. */
  private shelfTaps: number[] = []
  private domino: { t: number; books: Map<BookEntity, { index: number; count: number; sign: number }>; length: number } | null = null
  /** 1 April: every book stands on its head until one is tapped. */
  private upsideDown = false
  /** Seconds since the books were put right again, while they turn. */
  private righting: number | null = null
  private rightingDelay = new WeakMap<BookEntity, number>()

  private season: Season

  /**
   * stayAnyway: the visitor asked for the room again after it gave up earlier in this visit.
   * season and weather: what it looks like outside from the first frame on.
   */
  constructor(container: HTMLElement, callbacks: SceneCallbacks, themeId: RoomThemeId, stayAnyway: boolean, season: Season, weather: Weather) {
    this.season = season
    this.container = container
    this.callbacks = callbacks
    this.stayAnyway = stayAnyway
    this.theme = ROOM_THEMES[themeId]
    setRoomMaterials(this.theme)
    this.pilot = new QualityPilot(initialQuality(deviceHints()), storedQuality())
    // Edge smoothing is set once; only the weakest devices go without it.
    this.renderer = new THREE.WebGLRenderer({ antialias: this.quality < LOWEST, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = this.theme.exposure
    this.applyRendererQuality()
    container.appendChild(this.renderer.domElement)
    this.renderer.domElement.tabIndex = 0
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost)

    this.hemi = new THREE.HemisphereLight(this.theme.sky, this.theme.ground, this.theme.ambient)
    this.scene.add(this.hemi)
    this.scene.fog = new THREE.FogExp2(this.theme.fogColor, this.theme.fogDensity)
    this.scene.background = new THREE.Color(this.theme.fogColor)

    this.room = buildRoom(this.theme)
    this.scene.add(this.room.group)
    this.catNap = new CatNap(this.room.cat)
    // Parts that never stop moving cast no shadow, so the shadow maps can stay as they are (see
    // ShadowCache). They are small or behind glass; their shadows were hardly visible anyway.
    const restless = [
      this.room.pendulum,
      ...this.room.crystals,
      ...this.room.decor[1].children.filter((o) => o.userData.twinkle !== undefined),
      ...(this.room.badgeRewards.get('tongueTwister')?.children.filter((o) => o.userData.bubble !== undefined) ?? []),
    ]
    for (const part of restless) part.traverse((o) => { o.castShadow = false })
    this.mergeRoom()
    this.scene.add(this.frost.mesh)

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
    this.setWeather(weather)

    this.camera.rotation.order = 'YXZ'
    this.camera.position.set(START.x, EYE, START.z)
    applyMatte(this.scene)

    this.applyShadowQuality()
    this.applyLightQuality()
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
    this.bindInput()
    // A hidden tab pauses the timer, so the first frame back is not one long step.
    this.timer.connect(document)
    this.loop()
  }

  private get quality(): Quality {
    return this.pilot.level
  }

  // ---------- public API ----------

  /**
   * Starts the way into the library: the full flight to the chalet the first time in a browser session,
   * only the door afterwards. Reduced motion and weak devices get 'fade': the room is simply there, and
   * the caller fades it in.
   */
  enter(seenThisSession: boolean): EntryStart {
    const kind = chooseEntry({ reducedMotion, quality: this.quality, seenThisSession })
    if (kind === 'fade') return kind
    this.exterior = buildExterior(this.room.door, this.season)
    this.exterior.setWeather(this.weather)
    this.scene.add(this.exterior.group)
    applyMatte(this.exterior.group)
    this.exterior.group.traverse((o) => o.layers.enable(OUTSIDE_LAYER))
    // The knob outside belongs to the room's door. Every light stays on: another number of lights would compile the shaders again.
    this.room.door.traverse((o) => o.layers.enable(OUTSIDE_LAYER))
    this.scene.traverse((o) => { if (o instanceof THREE.Light) o.layers.enable(OUTSIDE_LAYER) })
    this.entry = { kind, t: 0 }
    this.applyEntryPose()
    return kind
  }

  /** Ends the way in at once, standing inside. */
  skipEntry(): void {
    if (!this.entry) return
    this.entry.t = ENTRY_DURATION[this.entry.kind]
    this.applyEntryPose()
    this.finishEntry()
  }

  private applyEntryPose(): void {
    if (!this.entry) return
    const pose = entryPose(this.entry.kind, this.entry.t)
    this.camera.position.set(pose.x, pose.y, pose.z)
    this.yaw = pose.yaw
    this.pitch = pose.pitch
    this.room.door.rotation.y = pose.door
  }

  private finishEntry(): void {
    this.entry = null
    this.frameWatch.reset()
    this.room.door.rotation.y = 0
    if (this.exterior) {
      this.scene.remove(this.exterior.group)
      this.exterior.dispose()
      this.exterior = null
    }
    this.callbacks.onEntered?.()
  }

  /** Seconds left of the way in. */
  private entryLeft(): number {
    return this.entry ? Math.max(0, ENTRY_DURATION[this.entry.kind] - this.entry.t) : 0
  }

  /** Whether the room was too much for this device and stopped drawing. */
  get hasGivenUp(): boolean {
    return this.gaveUp
  }

  update(books: SceneBook[], shelves: Shelf[], labels: Map<string, string>): void {
    const layout = computeLayout(shelves, books.map((b) => b.book), true)
    this.layout = layout
    this.loopStart = loopStartUnits(layout.used)

    const key = `${layout.used.left}|${layout.used.right}`
    if (key !== this.shelvesKey) {
      if (this.shelves) {
        this.scene.remove(this.shelves.group)
        this.shelves.dispose()
      }
      this.shelves = buildShelves(layout, this.theme)
      this.scene.add(this.shelves.group)
      applyMatte(this.shelves.group)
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
    this.syncInvite()
    this.initialised = true
  }

  /** 1 April: the books stand on their heads until one of them is tapped. */
  setUpsideDown(on: boolean): void {
    this.upsideDown = on
    if (on) this.righting = null
  }

  /** Text on the card and plaque of the inviting empty shelf. */
  setInviteLabel(label: string, plaque: string): void {
    if (label === this.inviteLabel && plaque === this.invitePlaque) return
    this.inviteLabel = label
    this.invitePlaque = plaque
    this.syncInvite()
  }

  /** A suggested book to lean into the empty shelf, or null for none. */
  setSuggestion(suggestion: SceneSuggestion | null): void {
    this.suggestionData = suggestion
    this.syncInvite()
  }

  /** How many pieces of decoration the library has earned (see onboarding/guide). */
  setDecor(level: number): void {
    this.room.decor.forEach((group, i) => {
      const earned = i < level
      if (earned && !group.visible) {
        group.visible = true
        // Pieces earned while the room is open grow into place; earlier ones are simply there.
        group.scale.setScalar(this.decorLevel !== null && i >= this.decorLevel && !reducedMotion ? 0.01 : 1)
      } else if (!earned) {
        group.visible = false
      }
    })
    this.decorLevel = level
  }

  /** Walks to where a book now stands: its shelf, the reading table or the crate. */
  focusBook(id: string): void {
    const target = this.layout?.books.get(id)
    if (!target) return
    if (target.place === 'shelf' && target.shelfId) this.goToShelf(target.shelfId)
    else if (target.place === 'table') this.lookAtTable()
    else {
      const pos = new THREE.Vector3(0.4, EYE, CRATE.z + 1.6)
      this.leaveLoop()
      this.goal = { pos, yaw: Math.atan2(-(CRATE.x - pos.x), -(CRATE.z - pos.z)), pitch: -0.55 }
    }
  }

  /** Walks right up to a book, wherever it stands, and takes it out. */
  fetchBook(id: string): void {
    const target = this.layout?.books.get(id)
    if (!target) return
    this.focusBook(id)
    if (!this.goal) return
    if (target.place === 'shelf') {
      // In front of the book itself: a full genre is several shelf units wide.
      this.goal.pos.z = target.z
      this.goal.pitch = Math.atan2(target.y - EYE, Math.abs(target.x - this.goal.pos.x))
    }
    this.goal.fetch = id
  }

  /** Draws the badges on the board on the back wall, with the words for hovering over it and the cat. */
  setBadges(title: string, badges: BoardBadge[], labels: { board: string; cat: string }): void {
    drawBadgeBoard(this.room.badgeBoard, title, badges, this.theme)
    this.room.badgeBoard.mesh.userData.label = labels.board
    this.room.catHit.userData.label = labels.cat
  }

  /** Shows the room's reward for each earned badge; one earned while the room is open grows into place. */
  setBadgeRewards(earned: string[]): void {
    for (const [id, group] of this.room.badgeRewards) {
      const has = earned.includes(id)
      if (has && !group.visible) {
        group.visible = true
        group.scale.setScalar(this.rewardsShown && !reducedMotion ? 0.01 : 1)
      } else if (!has) {
        group.visible = false
      }
    }
    this.rewardsShown = true
  }

  /** Walks up to the reward of a badge and looks at it. */
  lookAtReward(id: string): void {
    const group = this.room.badgeRewards.get(id)
    if (!group) return
    const scale = group.scale.x
    group.scale.setScalar(1)
    const at = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3())
    group.scale.setScalar(scale)
    // Things by a side wall are seen from across the room, things by the door from in front of it.
    const side = Math.abs(at.x) > 1.5
    const back = at.z > ENTRANCE_DEPTH - 1.5
    const pos = this.clampPosition(side
      ? new THREE.Vector3(at.x - Math.sign(at.x) * 1.8, EYE, at.z)
      : new THREE.Vector3(at.x * 0.35, EYE, back ? at.z - 1.8 : Math.min(at.z + 1.4, ENTRANCE_DEPTH - 0.6)))
    this.leaveLoop()
    this.goal = { pos, yaw: Math.atan2(-(at.x - pos.x), -(at.z - pos.z)), pitch: Math.atan2(at.y - EYE, Math.hypot(at.x - pos.x, at.z - pos.z)) }
  }

  /** Turns round to the board of badges on the back wall. */
  lookAtBadges(): void {
    const { x, y, z } = BADGE_BOARD
    const pos = this.clampPosition(new THREE.Vector3(x * 0.6, EYE, z - 2.1))
    this.leaveLoop()
    this.goal = { pos, yaw: Math.atan2(-(x - pos.x), -(z - pos.z)), pitch: Math.atan2(y - EYE, Math.hypot(x - pos.x, z - pos.z)) }
  }

  /** Walks over to an earned piece of decoration and looks at it. */
  lookAtDecor(index: number): void {
    const group = this.room.decor[index]
    if (!group) return
    const at = group.getWorldPosition(new THREE.Vector3())
    // Height to look at: the globe, the fairy lights, the clock, the chair, the ladder, the chandelier, the gallery.
    const y = [0.9, 2.8, 1.5, 0.8, 1.6, 2.6, 1.9][index] ?? 1
    // Pieces at the back of the room are seen from the front, the rest from behind.
    const back = at.z > ENTRANCE_DEPTH - 2.5
    const pos = this.clampPosition(new THREE.Vector3(at.x * 0.3, EYE, back ? at.z - 2.6 : Math.min(at.z + 2.4, ENTRANCE_DEPTH - 0.6)))
    this.leaveLoop()
    this.goal = { pos, yaw: Math.atan2(-(at.x - pos.x), -(at.z - pos.z)), pitch: Math.atan2(y - EYE, Math.hypot(at.x - pos.x, at.z - pos.z)) }
  }

  /** Walks up to the inviting empty shelf. */
  goToInvite(): void {
    const slot = this.layout?.invite
    if (!slot) return
    // On a tall phone screen the guide's card covers the lower half: step back and look down a little,
    // so the empty shelf shows above the card.
    const tall = this.camera.aspect < 1
    const side = slot.wall === 'left' ? 1 : -1
    const turn = tall ? 0 : 0.3
    this.leaveLoop()
    this.goal = {
      pos: this.clampPosition(new THREE.Vector3(side * (tall ? 0.75 : 0.35), EYE, slot.z + (tall ? 0 : 0.55))),
      yaw: side * (Math.PI / 2 - turn),
      pitch: tall ? -0.32 : -0.1,
    }
  }

  setWeather(weather: Weather): void {
    this.weather = weather
    const material = this.room.sky.material as THREE.MeshBasicMaterial
    material.map?.dispose()
    material.map = weather === 'sunny' ? daySky() : nightSky(weather)
    material.needsUpdate = true
    this.room.moon.visible = weather === 'snow' || weather === 'clear'
    this.room.sun.visible = weather === 'sunny'
    this.exterior?.setWeather(weather)
    const landscape = landscapeFor(this.season, weather)
    this.room.outdoor.setLandscape(landscape)
    const falling = weather === 'snow' || weather === 'rain'
    const { drift } = LANDSCAPES[landscape]
    this.particles.visible = falling || drift !== null
    // Far fewer petals or leaves than snowflakes.
    this.particles.geometry.setDrawRange(0, falling ? Infinity : 24)
    this.frost.mesh.visible = windowMistsOver(this.season, weather)
    const pm = this.particles.material as THREE.PointsMaterial
    pm.size = weather === 'rain' ? 0.018 : falling ? 0.03 : 0.045
    pm.color.set(weather === 'rain' ? '#9fb6cc' : falling ? '#ffffff' : drift ?? '#ffffff')
    this.applyDaylight()
  }

  /** Sunny days light the room through the window; at night the lamps carry it. */
  private applyDaylight(): void {
    const day = this.weather === 'sunny'
    const light = this.room.windowLight
    light.color.set(day ? '#ffe7b8' : '#a9bdf0')
    light.intensity = day ? 4.2 : 1.4
    this.hemi.color.set(this.theme.sky)
    // Without the small lamp lights, more ambient light keeps the shelves readable.
    this.hemi.intensity = this.theme.ambient * (day ? 2.2 : 1) * (QUALITY[this.quality].lampLights ? 1 : 1.8)
    this.room.cabinGlow.visible = !day && QUALITY[this.quality].lampLights
    this.room.cabinWindows.color.set(day ? '#3b3f48' : '#ffb85c')
  }

  /** Takes a book out of its shelf and brings it up in front of the camera. */
  presentBook(id: string): void {
    const entity = this.presentable(id)
    if (!entity) return
    if (this.presented && this.presented.id !== id) this.releaseBook()
    this.goal = null
    this.keys.clear()
    this.setHover(null, 0, 0)
    this.presented = { id, t: reducedMotion ? 1 : 0, from: entity.mesh.position.clone(), fromQuat: entity.mesh.quaternion.clone(), arrived: false, hidden: false }
  }

  /** A shelved book, or the suggested one in the empty shelf. */
  private presentable(id: string): BookEntity | undefined {
    return this.books.get(id) ?? (this.suggestion?.id === id ? this.suggestion.entity : undefined)
  }

  /** Hides the held book while the opened book is shown over the scene. */
  setPresentedHidden(hidden: boolean): void {
    if (!this.presented) return
    this.presented.hidden = hidden
    const entity = this.presentable(this.presented.id)
    if (entity) entity.mesh.visible = !hidden
  }

  /** Lets the held book fly back to wherever it now belongs. */
  releaseBook(): void {
    if (!this.presented) return
    const entity = this.presentable(this.presented.id)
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
    this.disposed = true
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost)
    cancelAnimationFrame(this.frame)
    this.timer.dispose()
    this.resizeObserver.disconnect()
    this.unbindInput()
    this.exterior?.dispose()
    this.exterior = null
    this.shelves?.dispose()
    for (const b of this.books.values()) this.disposeBook(b)
    for (const p of this.plaques.values()) this.disposePlaque(p)
    if (this.invite) this.disposeGroup(this.invite.group)
    if (this.suggestion) this.disposeGroup(this.suggestion.entity.mesh)
    this.invite = null
    this.suggestion = null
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
      forgetMatte(m)
      m.dispose()
    }
  }

  // ---------- syncing ----------

  private syncPlaque(slot: ShelfSlot, label: string): void {
    const key = `${label}|${slot.wall}|${slot.start}|${slot.width}`
    const existing = this.plaques.get(slot.id)
    if (existing?.key === key) return
    if (existing) this.disposePlaque(existing)
    const material = new THREE.MeshStandardMaterial({ map: plaqueTexture(label, this.theme), metalness: 0.6, roughness: 0.35 })
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.094, 0.008), material)
    // On the board above the user's rows, in the middle of the shelf.
    const y = BOARD_Y[USER_ROWS[USER_ROWS.length - 1] + 1] + 0.065
    const w = shelfToWorld(slot, 0, SHELF_DEPTH / 2 + 0.006)
    mesh.position.set(w.x, y, w.z)
    mesh.rotation.y = slot.rotY
    mesh.castShadow = true
    mesh.userData = { shelfId: slot.id, label, std: material }
    applyMatteTo(mesh)
    this.scene.add(mesh)
    this.plaques.set(slot.id, { mesh, key })
  }

  private syncInvite(): void {
    const slot = this.layout?.invite
    const key = slot ? `${this.inviteLabel}|${this.invitePlaque}|${slot.wall}|${slot.start}` : ''
    if (this.invite?.key !== key) {
      if (this.invite) this.disposeGroup(this.invite.group)
      this.invite = null
      if (slot) {
        const group = new THREE.Group()
        const ghosts: THREE.MeshBasicMaterial[] = []
        const row = USER_ROWS[0]
        const base = BOARD_Y[row] + BOARD_THICKNESS / 2
        const at = (lx: number, y: number, lz: number, object: THREE.Object3D) => {
          const w = shelfToWorld(slot, lx, lz)
          object.position.set(w.x, y, w.z)
          object.rotation.y = slot.rotY
          group.add(object)
        }
        // Glowing outlines of the spines of books still to come.
        const spine = ghostSpineTexture()
        for (let i = 0; i < 5; i += 1) {
          const height = 0.27 + (i % 3) * 0.03
          const material = new THREE.MeshBasicMaterial({ map: spine, transparent: true, opacity: 0.6, depthWrite: false })
          ghosts.push(material)
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.04, height), material)
          mesh.userData = { invite: true, keep: true, label: this.inviteLabel }
          at(-UNIT_WIDTH / 2 + 0.08 + i * 0.05, base + height / 2, SHELF_DEPTH / 2 - 0.07, mesh)
        }
        // A printed place card in a small wooden block says what the empty shelf is for.
        const paper = new THREE.MeshStandardMaterial({ color: this.theme.plate, roughness: 0.9 })
        const face = new THREE.MeshStandardMaterial({ map: inviteCardTexture(this.inviteLabel, this.theme), roughness: 0.85 })
        const card = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.3, 0.004), [paper, paper, paper, paper, face, paper])
        card.userData = { invite: true, label: this.inviteLabel }
        at(CARD_X, base + 0.012 + 0.15, 0.03, card)
        card.rotateX(-0.08)
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.026, 0.05), new THREE.MeshStandardMaterial({ color: this.theme.shelfBack, roughness: 0.55 }))
        stand.userData = { invite: true, label: this.inviteLabel }
        at(CARD_X, base + 0.013, 0.03, stand)
        card.castShadow = true
        stand.castShadow = true
        const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.094, 0.008), new THREE.MeshStandardMaterial({ map: plaqueTexture(this.invitePlaque, this.theme), metalness: 0.6, roughness: 0.35 }))
        plaque.userData = { invite: true, label: this.inviteLabel }
        at(0, BOARD_Y[USER_ROWS[USER_ROWS.length - 1] + 1] + 0.065, SHELF_DEPTH / 2 + 0.006, plaque)
        applyMatte(group)
        this.scene.add(group)
        this.invite = { group, key, ghosts }
      }
    }

    // The suggestion leans against the side panel of the empty shelf, its spine towards the corridor.
    const data = this.suggestionData
    const suggestionKey = slot && data ? `${key}|${data.id}` : ''
    if (this.suggestion?.key === suggestionKey) return
    if (this.suggestion) this.disposeGroup(this.suggestion.entity.mesh)
    this.suggestion = null
    if (!slot || !data) return
    const mesh = new THREE.Mesh(bookGeometry(SUGGESTION.thickness, SUGGESTION.height, SUGGESTION.depth), [new THREE.MeshStandardMaterial({ map: bookTexture(data.title, data.color, null, spineDirection(data.language), 'none'), roughness: 0.75 })])
    mesh.castShadow = true
    mesh.userData = { suggestionId: data.id, label: data.label, std: mesh.material }
    const base = BOARD_Y[USER_ROWS[0]] + BOARD_THICKNESS / 2
    const pose = leaningPose(UNIT_WIDTH / 2 - SIDE_PANEL / 2, SUGGESTION.thickness, SUGGESTION.height, SUGGESTION.lean)
    const w = shelfToWorld(slot, pose.x, SHELF_DEPTH / 2 - 0.12)
    mesh.position.set(w.x, base + pose.y, w.z)
    mesh.quaternion.copy(leaningQuaternion(slot.rotY, SUGGESTION.lean))
    applyMatteTo(mesh)
    this.scene.add(mesh)
    const entity: BookEntity = {
      mesh, key: suggestionKey, from: mesh.position.clone(), to: mesh.position.clone(), fromRot: mesh.rotation.clone(),
      toRot: mesh.rotation.clone(), t: 1, delay: 0, lift: 0, fromQuat: mesh.quaternion.clone(),
    }
    this.suggestion = { entity, id: data.id, key: suggestionKey }
  }

  /** On the day a book moved in, years ago, it wears a party hat (on top, also when lying down). */
  private syncPartyHat(mesh: THREE.Mesh, item: SceneBook, lying: boolean): void {
    const { book } = item
    mesh.userData.label = `${book.title}${book.authors[0] ? ` – ${book.authors[0]}` : ''}${item.birthday ? ' 🎂' : ''}`
    let hat = mesh.children.find((o) => o.userData.partyHat)
    if (!item.birthday) {
      if (hat) {
        mesh.remove(hat)
        this.disposeGroup(hat)
      }
      return
    }
    if (!hat) {
      hat = partyHat()
      applyMatte(hat)
      mesh.add(hat)
    }
    const box = (mesh.geometry as THREE.BoxGeometry).parameters
    // Lying down, the book's local x points up.
    if (lying) {
      hat.position.set(box.width / 2, 0, 0)
      hat.rotation.set(0, 0, -Math.PI / 2 + 0.18)
    } else {
      hat.position.set(0, box.height / 2, 0)
      hat.rotation.set(0, 0, 0.18)
    }
  }

  private bookMaterials(item: SceneBook): THREE.MeshStandardMaterial[] {
    return [new THREE.MeshStandardMaterial({ map: bookTexture(item.book.title, item.color, item.languageCode, spineDirection(item.book.language), item.book.status), roughness: 0.75 })]
  }

  private syncBook(item: SceneBook, target: BookTarget): void {
    const { book } = item
    const key = `${book.title}|${item.color}|${item.languageCode}|${book.status}`
    let entity = this.books.get(book.id)
    if (!entity) {
      const size = bookSize(book)
      const mesh = new THREE.Mesh(bookGeometry(size.thickness, size.height, size.depth), this.bookMaterials(item))
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.userData = { bookId: book.id, label: `${book.title}${book.authors[0] ? ` – ${book.authors[0]}` : ''}`, std: mesh.material }
      const pos = new THREE.Vector3(target.x, target.y, target.z)
      const rot = new THREE.Euler(0, target.rotY, target.lying ? Math.PI / 2 : 0, 'YXZ')
      entity = { mesh, key, from: pos.clone(), to: pos.clone(), fromRot: rot.clone(), toRot: rot.clone(), t: 1, delay: 0, lift: 0, fromQuat: new THREE.Quaternion().setFromEuler(rot) }
      // Only books the reader just added fly in. Books that merely load (the account's library arriving
      // after the guest one, a copy from another device) are simply on their shelves.
      if (item.arriving && !reducedMotion) {
        // New books fly in from the visitor, so it is clear where they went. While the visitor is still
        // on the way in, they wait for them inside, hidden until their flight starts.
        const viewer = this.camera
        if (this.entry) {
          const end = entryPose(this.entry.kind, ENTRY_DURATION[this.entry.kind])
          viewer.position.set(end.x, end.y, end.z)
          viewer.rotation.set(end.pitch, end.yaw, 0)
        }
        viewer.updateMatrixWorld()
        entity.from.copy(new THREE.Vector3(0.15, -0.25, -0.7).applyMatrix4(viewer.matrixWorld))
        if (this.entry) this.applyEntryPose()
        entity.t = 0
        // Books found while away wait a moment, until the room is on screen.
        entity.delay = this.entry ? this.entryLeft() + 0.3 : this.initialised ? 0.15 : 0.9
      }
      mesh.position.copy(entity.t < 1 ? entity.from : pos)
      mesh.visible = entity.t >= 1 || entity.delay <= 0
      mesh.rotation.copy(rot)
      this.books.set(book.id, entity)
      this.scene.add(mesh)
    } else if (entity.key !== key) {
      this.disposeBookMaterials(entity.mesh)
      entity.mesh.userData.std = this.bookMaterials(item)
      entity.key = key
    }
    // The page count can arrive after the book: its box grows to the thickness the layout reckons with.
    const { thickness, height, depth } = bookSize(book)
    if ((entity.mesh.geometry as THREE.BoxGeometry).parameters.width !== thickness) {
      entity.mesh.geometry.dispose()
      entity.mesh.geometry = bookGeometry(thickness, height, depth)
    }

    const std = entity.mesh.userData.std as THREE.MeshStandardMaterial[]
    for (const m of new Set(std)) {
      if (m === MAT.pages) continue
      forgetMatte(m)
      m.transparent = item.faded
      m.opacity = item.faded ? 0.18 : 1
    }
    applyMatteTo(entity.mesh)
    this.syncPartyHat(entity.mesh, item, target.lying)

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
    // A tap during the way in skips it.
    if (this.entry) {
      this.skipEntry()
      return
    }
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.renderer.domElement.setPointerCapture(e.pointerId)
    this.catNap.poke()
    // On the misted window a finger draws instead of looking around.
    if (this.touches.size === 1 && this.frost.mesh.visible) {
      const hit = this.pick(e)
      if (hit?.object === this.frost.mesh && hit.uv) {
        this.drawing = e.pointerId
        this.frost.start(hit.uv)
        return
      }
    }
    if (this.drawing !== null) {
      this.drawing = null
      this.frost.end()
    }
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
    if (this.entry) return
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.drawing === e.pointerId) {
      const hit = this.raycast(e, [this.frost.mesh])
      if (hit?.uv) this.frost.stroke(hit.uv)
      else this.frost.end()
      return
    }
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
    if (this.drawing === e.pointerId) {
      this.drawing = null
      this.frost.end()
      return
    }
    if (this.pinch !== null) {
      // Walking ends with the last finger; no tap is counted for it.
      if (this.touches.size === 0) this.pinch = null
      return
    }
    const drag = this.drag
    this.drag = null
    if (!drag || drag.moved) return
    const picked = this.pick(e)
    // The shelves themselves only count for taps (the dominoes), so they are tested here and not on hover.
    const shelfHit = this.shelves ? this.raycast(e, [this.shelves.group], true) : null
    if (shelfHit && (!picked || shelfHit.distance < picked.distance)) {
      this.tapShelf(shelfHit.point)
      return
    }
    const hit = picked
    if (!hit) return
    const data = hit.object.userData
    // Whatever opens now (a sheet, a dialog) must not be closed again by the click the browser sends after the tap.
    this.swallowNextClick()
    if (data.bookId && this.upsideDown) this.rightBooks()
    else if (data.bookId) {
      this.presentBook(data.bookId)
      this.callbacks.onOpenBook(data.bookId)
    }
    else if (data.shelfId) this.callbacks.onEditShelf(data.shelfId)
    else if (data.invite) this.callbacks.onInvite()
    else if (data.suggestionId) {
      // The suggestion opens like every other book: out of the shelf and up to the visitor.
      this.presentBook(data.suggestionId)
      this.callbacks.onOpenBook(data.suggestionId)
    }
    else if (data.door) this.openDoor()
    else if (data.cat) {
      // A sleeping cat yawns instead of leaning into the hand.
      if (!this.catNap.tap()) this.petted = 0
      this.callbacks.onPetCat()
    }
    else if (data.badges) this.callbacks.onBadges()
    else if (hit.object === this.room.floor) this.goal = { pos: this.clampPosition(new THREE.Vector3(hit.point.x, EYE, hit.point.z)) }
  }

  /**
   * On touch screens the browser fires a click after pointerup, aimed at whatever lies under the finger by then.
   * A tap that just opened a sheet would land that click on the sheet's backdrop and close it again at once.
   */
  private swallowNextClick(): void {
    const swallow = (e: MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()
      done()
    }
    const done = () => {
      clearTimeout(timer)
      window.removeEventListener('click', swallow, true)
    }
    // A click that comes later than this is a new tap, not the tail of this one.
    const timer = setTimeout(done, 400)
    window.addEventListener('click', swallow, true)
  }

  private onPointerLeave = () => this.setHover(null, 0, 0)

  private onPointerCancel = (e: PointerEvent) => {
    this.touches.delete(e.pointerId)
    if (this.drawing === e.pointerId) {
      this.drawing = null
      this.frost.end()
    }
    if (this.touches.size === 0) this.pinch = null
    if (this.drag?.id === e.pointerId) this.drag = null
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    this.catNap.poke()
    if (this.entry) {
      this.skipEntry()
      return
    }
    this.walk(-e.deltaY * 0.004)
  }

  /** Steps forward (or back, when negative) in the direction the camera looks. */
  private walk(distance: number): void {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    const from = this.goal?.pos ?? this.camera.position
    this.goal = { pos: this.clampPosition(from.clone().addScaledVector(forward, distance)) }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.catNap.poke()
    if (this.entry) {
      this.skipEntry()
      return
    }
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
    el.addEventListener('pointerdown', this.wake, { passive: true })
    el.addEventListener('pointerdown', this.onPointerDown)
    el.addEventListener('pointermove', this.wake, { passive: true })
    el.addEventListener('pointermove', this.onPointerMove)
    el.addEventListener('pointerup', this.onPointerUp)
    el.addEventListener('pointerleave', this.onPointerLeave)
    el.addEventListener('pointercancel', this.onPointerCancel)
    el.addEventListener('wheel', this.wake, { passive: true })
    el.addEventListener('wheel', this.onWheel, { passive: false })
    el.addEventListener('keydown', this.wake, { passive: true })
    el.addEventListener('keydown', this.onKeyDown)
    el.addEventListener('keyup', this.onKeyUp)
    el.addEventListener('blur', this.onBlur)
  }

  private unbindInput(): void {
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this.wake)
    el.removeEventListener('pointerdown', this.onPointerDown)
    el.removeEventListener('pointermove', this.wake)
    el.removeEventListener('pointermove', this.onPointerMove)
    el.removeEventListener('pointerup', this.onPointerUp)
    el.removeEventListener('pointerleave', this.onPointerLeave)
    el.removeEventListener('pointercancel', this.onPointerCancel)
    el.removeEventListener('wheel', this.wake)
    el.removeEventListener('wheel', this.onWheel)
    el.removeEventListener('keydown', this.wake)
    el.removeEventListener('keydown', this.onKeyDown)
    el.removeEventListener('keyup', this.onKeyUp)
    el.removeEventListener('blur', this.onBlur)
  }

  private raycast(e: PointerEvent, targets: THREE.Object3D[], recursive = false): THREE.Intersection | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    this.raycaster.far = 14
    return this.raycaster.intersectObjects(targets, recursive)[0] ?? null
  }

  private pick(e: PointerEvent): THREE.Intersection | null {
    const targets: THREE.Object3D[] = [this.room.floor]
    for (const b of this.books.values()) targets.push(b.mesh)
    for (const p of this.plaques.values()) targets.push(p.mesh)
    if (this.invite) targets.push(...this.invite.group.children)
    if (this.suggestion) targets.push(this.suggestion.entity.mesh)
    this.room.door.traverse((o) => { if (o.userData.door) targets.push(o) })
    targets.push(this.room.catHit, this.room.badgeBoard.mesh)
    if (this.frost.mesh.visible) targets.push(this.frost.mesh)
    return this.raycast(e, targets)
  }

  /** Five quick taps on a shelf knock its books over like dominoes. The view stays put, so every tap lands. */
  private tapShelf(point: THREE.Vector3): void {
    const { taps, fired } = countTaps(this.shelfTaps, performance.now())
    this.shelfTaps = taps
    if (fired && !reducedMotion && !this.domino) this.startDomino(point)
  }

  /** The standing books on that wall near the tap fall one after the other, row by row, and stand up again. */
  private startDomino(point: THREE.Vector3): void {
    const left = point.x < 0
    const near = [...this.books.values()].filter((b) =>
      b.t >= 1 && b.toRot.z === 0 && (b.to.x < 0) === left && Math.abs(b.to.z - point.z) < 1.1 && b.mesh.userData.bookId !== this.presented?.id)
    const rows = new Map<number, BookEntity[]>()
    for (const b of near) {
      const row = Math.round(b.to.y * 10)
      rows.set(row, [...(rows.get(row) ?? []), b])
    }
    const books = new Map<BookEntity, { index: number; count: number; sign: number }>()
    let longest = 0
    for (const row of rows.values()) {
      // From the entrance end towards the depth of the corridor.
      row.sort((a, b) => b.to.z - a.to.z)
      longest = Math.max(longest, row.length)
      row.forEach((b, index) => {
        // Lean so the top moves away from the entrance, onto the next book.
        const across = new THREE.Vector3(1, 0, 0).applyEuler(b.toRot)
        books.set(b, { index, count: row.length, sign: across.z > 0 ? 1 : -1 })
      })
    }
    if (books.size) this.domino = { t: 0, books, length: dominoDuration(longest) }
  }

  /** 1 April is over for this visitor: the books turn the right way up again, one after the other. */
  private rightBooks(): void {
    this.upsideDown = false
    this.righting = reducedMotion ? null : 0
    for (const b of this.books.values()) this.rightingDelay.set(b, Math.random() * 0.6)
    this.callbacks.onRighted?.()
  }

  /** Extra pose on a book standing in its place: upside down on 1 April, leaning in the dominoes. */
  private eggPose(b: BookEntity): void {
    let flip = this.upsideDown ? 1 : 0
    if (this.righting !== null) {
      const t = THREE.MathUtils.clamp((this.righting - (this.rightingDelay.get(b) ?? 0)) / 0.5, 0, 1)
      flip = 1 - ease(t)
    }
    const d = this.domino?.books.get(b)
    const lean = d && this.domino ? d.sign * dominoLean(this.domino.t, d.index, d.count) : 0
    if (!flip && !lean) return
    if (lean) {
      // Tip over the bottom edge rather than the middle.
      const h = (b.mesh.geometry as THREE.BoxGeometry).parameters.height / 2
      b.mesh.position.add(new THREE.Vector3(-h * Math.sin(lean), h * Math.cos(lean) - h, 0).applyQuaternion(b.mesh.quaternion))
    }
    b.mesh.rotateZ(Math.PI * flip + lean)
  }

  private hover(e: PointerEvent): void {
    const hit = this.pick(e)
    const data = hit?.object.userData
    const object = hit && (data?.bookId || data?.shelfId || data?.door || data?.invite || data?.suggestionId || data?.cat || data?.badges) ? hit.object : null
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
    // The shadows are drawn again only when something moved; see ShadowCache.
    this.renderer.shadowMap.autoUpdate = false
    this.shadowCache.invalidate()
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
      this.shadowCache.invalidate()
      if (o instanceof THREE.Mesh) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true
      }
    })
  }

  /**
   * Turns the small lamp lights off or on. Every light makes every lit pixel more expensive, so this
   * matters most on older tablets. Changing the number of lights compiles the shaders once more.
   */
  private applyLightQuality(): void {
    const on = QUALITY[this.quality].lampLights
    const fire = this.room.fire.light
    this.scene.traverse((o) => {
      if (o instanceof THREE.PointLight && o !== fire) o.visible = on
    })
    this.applyDaylight()
  }

  /** Measures the frame rate and moves the quality with it. The way in is heavier than the room, so it does not count. */
  private watchFrames(elapsed: number): void {
    if (this.entry) return
    const quiet = this.isQuiet()
    if (quiet) this.busy = false
    // A better level compiles shaders, which shows least while nobody moves.
    if (quiet && this.pilot.climb()) {
      this.changeQuality()
      return
    }
    const average = this.frameWatch.add(elapsed)
    if (average === null) return
    const verdict = this.pilot.judge(average, this.busy)
    this.busy = true
    if (verdict === 'change') this.changeQuality()
    else if (verdict === 'give-up' && !this.stayAnyway) this.giveUp('slow')
  }

  /** Applies the pilot's new level and remembers it for the next visit. */
  private changeQuality(): void {
    storeQuality(this.pilot.memory)
    this.frameWatch.reset()
    this.busy = true
    this.applyRendererQuality()
    this.applyShadowQuality()
    this.applyLightQuality()
    this.resize()
  }

  /** Stops drawing and tells the library, which shows the flat shelves instead. */
  private giveUp(reason: 'slow' | 'lost'): void {
    if (this.gaveUp || this.disposed) return
    this.gaveUp = true
    cancelAnimationFrame(this.frame)
    this.pilot.giveUp()
    storeQuality(this.pilot.memory)
    this.callbacks.onTooSlow?.(reason)
  }

  /**
   * Safari drops the WebGL context when a tab needs too much memory; the canvas then freezes or turns
   * black. Rebuilding every texture and shader on such a device would likely run into the same wall.
   */
  private onContextLost = (event: Event) => {
    if (this.disposed) return
    event.preventDefault()
    this.giveUp('lost')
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
    this.watchFrames(elapsed)
    if (this.gaveUp) return
    // A quiet room (only the fire, the cat and the snow moving) draws at most 30 frames a second.
    this.pending += elapsed
    if (this.isQuiet() && this.pending < IDLE_FRAME) return
    const passed = this.pending
    this.pending = 0
    const dt = Math.min(passed, 0.05)
    // The way in keeps to the clock even on slow devices, so it never drags on.
    if (this.entry) this.entry.t += Math.min(passed, 0.25) - dt
    this.step(dt, this.timer.getElapsed())
    const entry = this.entry
    const outside = entry !== null && beforeDoorOpens(entry.kind, entry.t)
    // At first the room is drawn too and covered at once by the view from outside. That loads its shaders,
    // textures and shadows now instead of when the door opens.
    if (!outside || entry.t < WARM_UP) this.renderRoom()
    if (outside && entry.t < WARM_UP) this.renderer.compile(this.scene, this.camera)
    if (outside) {
      // The shadows stay as the whole room cast them: drawn now, those of everything inside would be missing.
      this.camera.layers.set(OUTSIDE_LAYER)
      this.renderer.render(this.scene, this.camera)
      this.camera.layers.set(0)
    }
  }

  private renderRoom(): void {
    if (this.renderer.shadowMap.enabled) {
      this.scene.updateMatrixWorld()
      if (this.shadowCache.check(this.scene)) this.renderer.shadowMap.needsUpdate = true
    }
    this.renderer.render(this.scene, this.camera)
  }

  /**
   * Joins the room's fixed parts into one mesh per material (see mergeStatic). Everything the scene
   * moves, shows, hides or lets the visitor tap stays a separate object. The rewards are joined each
   * on their own, since they appear and grow as a whole.
   */
  private mergeRoom(): void {
    const room = this.room
    const rewards = [...room.decor, ...room.badgeRewards.values()]
    const live = new Set<THREE.Object3D>([
      room.door, room.cat, room.catHit, room.floor, room.sky, room.moon, room.sun, room.badgeBoard.mesh,
      ...room.steam, room.fire.candle.flame, room.fire.candle.glow, room.pendulum, ...room.crystals,
      ...rewards,
    ])
    // Materials the scene changes later must not stand in for other parts.
    const changing = new Set<THREE.Material>([room.cabinWindows, room.fire.embers, ...room.outdoor.seasonal])
    mergeStatic(room.group, live, changing)
    for (const reward of rewards) mergeStatic(reward, new Set([room.pendulum, ...room.crystals]), changing)
  }

  /** Marks the room as in use, so it draws every frame again. */
  private wake = () => {
    this.lastActive = this.timer.getElapsed()
  }

  /** Nobody is doing anything: no input for a while, nothing flying, walking or opening. */
  private isQuiet(): boolean {
    if (this.timer.getElapsed() - this.lastActive < IDLE_AFTER) return false
    if (this.entry || this.goal || this.presented || this.leaving !== null || this.domino || this.righting !== null || this.petted !== null) return false
    if (this.keys.size || this.drag || this.touches.size || this.catNap.moving) return false
    for (const b of this.books.values()) if (b.t < 1 || b.lift > 0.01) return false
    if (this.suggestion && this.suggestion.entity.t < 1) return false
    return true
  }

  private step(dt: number, time: number): void {
    if (this.entry) {
      this.entry.t += dt
      this.applyEntryPose()
      this.exterior?.update(dt, time)
      if (this.entry.t >= ENTRY_DURATION[this.entry.kind]) this.finishEntry()
    }
    const k = this.keys
    if (k.size && !this.entry) {
      const turn = (k.has('arrowleft') || k.has('q') ? 1 : 0) - (k.has('arrowright') || k.has('e') ? 1 : 0)
      this.yaw += turn * dt * 1.8
      const forward = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
      const strafe = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0)
      const dir = new THREE.Vector3(-Math.sin(this.yaw) * forward + Math.cos(this.yaw) * strafe, 0, -Math.cos(this.yaw) * forward - Math.sin(this.yaw) * strafe)
      if (dir.lengthSq() > 0) this.camera.position.addScaledVector(dir.normalize(), dt * 2.2)
      this.clampPosition(this.camera.position)
    }

    if (this.goal && !this.entry) {
      const f = reducedMotion ? 1 : 1 - Math.exp(-dt * 3.5)
      this.camera.position.lerp(this.goal.pos, f)
      if (this.goal.yaw !== undefined) this.yaw = angleLerp(this.yaw, this.goal.yaw, f)
      if (this.goal.pitch !== undefined) this.pitch = THREE.MathUtils.lerp(this.pitch, this.goal.pitch, f)
      const fetch = this.goal.fetch
      if (fetch && this.camera.position.distanceTo(this.goal.pos) < 0.06) {
        this.goal = null
        if (this.books.has(fetch)) {
          this.presentBook(fetch)
          this.callbacks.onOpenBook(fetch)
        }
      } else if (this.camera.position.distanceTo(this.goal.pos) < 0.01 && (this.goal.yaw === undefined || Math.abs(Math.sin(this.yaw - this.goal.yaw)) < 0.005)) this.goal = null
    }
    this.camera.rotation.set(this.pitch, this.yaw, 0)
    this.keepInLoop()
    this.placeLampLights()

    this.camera.updateMatrixWorld()
    const held = this.presented
    const heldEntity = held ? this.presentable(held.id) : undefined
    for (const b of this.books.values()) this.stepBook(b, held, heldEntity, dt, true)
    if (this.suggestion) this.stepBook(this.suggestion.entity, held, heldEntity, dt, false)
    if (this.domino) {
      this.domino.t += dt
      if (this.domino.t > this.domino.length) this.domino = null
    }
    if (this.righting !== null) {
      this.righting += dt
      if (this.righting > 1.2) this.righting = null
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
    // Petted, the cat leans its head into the hand and swishes its tail for a moment.
    const head = this.room.cat.getObjectByName('head')
    if (head && this.petted !== null && !this.catNap.busy) {
      this.petted += dt
      const base = head.userData.baseRot as THREE.Euler
      const t = Math.min(1, this.petted / 1.6)
      const lean = reducedMotion ? 0 : Math.sin(t * Math.PI) * (0.35 + Math.sin(this.petted * 9) * 0.06)
      head.rotation.set(base.x + lean, base.y, base.z + lean * 0.6)
      if (tail && !reducedMotion) tail.rotation.y += Math.sin(t * Math.PI) * Math.sin(this.petted * 12) * 0.25
      if (t >= 1) {
        head.rotation.copy(base)
        this.petted = null
      }
    }

    this.catNap.step(dt, time, reducedMotion)
    this.frost.step(dt)

    // The placeholder books glow softly, like a light left on for someone.
    if (this.invite) {
      const glowing = reducedMotion ? 0.6 : 0.55 + Math.sin(time * 2.2) * 0.2
      for (const m of this.invite.ghosts) m.opacity = glowing
    }
    // Earned decoration grows into place; the clock ticks, the fairy lights twinkle.
    for (const group of this.room.decor) {
      if (group.visible && group.scale.x < 1) group.scale.setScalar(Math.min(1, group.scale.x + dt * 1.2 * (1.2 - group.scale.x)))
    }
    if (this.room.decor[2].visible && !reducedMotion) this.room.pendulum.rotation.z = Math.sin(time * Math.PI) * 0.12
    for (const group of this.room.badgeRewards.values()) {
      if (group.visible && group.scale.x < 1) group.scale.setScalar(Math.min(1, group.scale.x + dt * 1.2 * (1.2 - group.scale.x)))
    }
    const potion = this.room.badgeRewards.get('tongueTwister')
    if (potion?.visible && !reducedMotion) {
      for (const bubble of potion.children) {
        const i = bubble.userData.bubble as number | undefined
        if (i === undefined) continue
        const t = (time * 0.6 + i / 3) % 1
        bubble.position.y = 0.21 + t * 0.14
        bubble.position.x = Math.sin(time * 3 + i) * 0.01
        bubble.scale.setScalar(1 - t * 0.7)
      }
    }
    if (this.room.decor[5].visible && !reducedMotion) {
      for (const flame of this.room.crystals) flame.scale.set(1, 1.8 + Math.sin(time * 7 + (flame.userData.twinkle as number)) * 0.25, 1)
    }
    if (this.room.decor[1].visible && !reducedMotion) {
      for (const bulb of this.room.decor[1].children) {
        const phase = bulb.userData.twinkle as number | undefined
        if (phase !== undefined) bulb.scale.setScalar(0.85 + Math.sin(time * 2.3 + phase) * 0.25)
      }
    }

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
    // The candle on the mantel burns calmer than the fire: a small, slow flicker with a gentle sway.
    const candle = fire.candle.flame
    const c = candle.userData as { x: number; w: number; h: number }
    const flicker = wave(time * 0.8, 5.1)
    candle.scale.set(c.w * (1 - flicker * 0.06), c.h * (1 + flicker * 0.12), 1)
    candle.position.x = c.x + Math.sin(time * 1.9) * 0.0015
    fire.candle.glow.material.opacity = 0.4 + flicker * 0.08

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
        let z = positions.getZ(i) + (this.weather === 'rain' ? 0 : Math.sin(time * 0.8 + i) * 0.0015)
        if (y < b.minY) { y = b.maxY; z = b.minZ + Math.random() * (b.maxZ - b.minZ) }
        positions.setY(i, y)
        positions.setZ(i, z)
      }
      positions.needsUpdate = true
    }
  }

  /** One frame of a book: held up to the visitor, flying to its place, or standing there. */
  private stepBook(b: BookEntity, held: LibraryScene['presented'], heldEntity: BookEntity | undefined, dt: number, shelved: boolean): void {
    if (held && b === heldEntity) {
      this.stepPresented(held, b, dt)
      return
    }
    b.lift = THREE.MathUtils.lerp(b.lift, this.hovered === b.mesh ? 1 : 0, 1 - Math.exp(-dt * 12))
    if (b.t < 1) {
      // A book waiting for its flight is not shown: it would hang in the air by the door.
      b.mesh.visible = b.delay <= 0
      if (b.delay > 0) { b.delay -= dt; return }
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
      if (shelved) this.eggPose(b)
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
    // A book that turned into another entity while held (a suggestion just added) stays hidden too.
    b.mesh.visible = !held.hidden
    if (held.t >= 1 && !held.arrived) {
      held.arrived = true
      this.callbacks.onBookPresented(held.id)
    }
  }

  // ---------- cleanup ----------

  private disposeBookMaterials(mesh: THREE.Mesh): void {
    for (const m of new Set(mesh.userData.std as THREE.MeshStandardMaterial[])) {
      if (m === MAT.pages) continue
      forgetMatte(m)
      m.map?.dispose()
      m.dispose()
    }
  }

  private disposeBook(entity: BookEntity): void {
    this.scene.remove(entity.mesh)
    for (const hat of entity.mesh.children.filter((o) => o.userData.partyHat)) this.disposeGroup(hat)
    entity.mesh.geometry.dispose()
    this.disposeBookMaterials(entity.mesh)
  }

  /** Removes an object and frees what only it uses; the shared page material stays. */
  private disposeGroup(root: THREE.Object3D): void {
    this.scene.remove(root)
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      for (const m of new Set([o.userData.std ?? o.material].flat() as THREE.Material[])) {
        if (m === MAT.pages) continue
        forgetMatte(m)
        for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose()
        m.dispose()
      }
    })
  }

  private disposePlaque(plaque: PlaqueEntity): void {
    this.scene.remove(plaque.mesh)
    plaque.mesh.geometry.dispose()
    const m = plaque.mesh.userData.std as THREE.MeshStandardMaterial
    forgetMatte(m)
    m.map?.dispose()
    m.dispose()
  }
}
