import * as THREE from 'three'
import { CAT_SLEEP_AFTER } from '../eggs/eggs'
import { ENTRANCE_WIDTH, WINDOW } from './layout'

/** Hidden surprises in the room: the cat's nap, the frosted window and the party hat. */

const noOutline = (material: THREE.Material) => {
  material.userData.outlineParameters = { visible: false }
  return material
}

/** A little striped party hat with a pompom; its base sits at y = 0. */
export function partyHat(): THREE.Group {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ff5c8a'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#ffd23f'
  for (let x = -64; x < 64; x += 16) {
    ctx.beginPath()
    ctx.moveTo(x, 64)
    ctx.lineTo(x + 8, 64)
    ctx.lineTo(x + 72, 0)
    ctx.lineTo(x + 64, 0)
    ctx.fill()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const hat = new THREE.Group()
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.075, 20), new THREE.MeshStandardMaterial({ map, roughness: 0.6 }))
  cone.position.y = 0.0375
  const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff4d6', roughness: 0.9 }))
  pompom.position.y = 0.077
  hat.add(cone, pompom)
  hat.rotation.z = 0.18
  hat.userData.partyHat = true
  return hat
}

/**
 * Mist on the window when it snows. Drawing on it with a finger or the mouse wipes it away, so a heart
 * (or anything else) shows the snowy night behind it. The mist creeps back after a while.
 */
export class FrostedPane {
  readonly mesh: THREE.Mesh
  private canvas = document.createElement('canvas')
  private ctx: CanvasRenderingContext2D
  /** The untouched mist, drawn once; strokes are cut out of a copy of it. */
  private mist = document.createElement('canvas')
  private texture: THREE.CanvasTexture
  private strokes: { x: number; y: number }[][] = []
  private drawing = false
  /** Seconds since the last stroke; the mist returns after REGROW. */
  private sinceStroke: number | null = null
  private static REGROW = 60

  constructor() {
    const h = WINDOW.top - WINDOW.bottom
    for (const c of [this.canvas, this.mist]) {
      c.width = 256
      c.height = Math.round(256 * h / WINDOW.width)
    }
    this.ctx = this.canvas.getContext('2d')!
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    const material = noOutline(new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, fog: false }))
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(WINDOW.width - 0.04, h - 0.04), material)
    // Just outside the frame and muntins, facing into the room.
    this.mesh.position.set(ENTRANCE_WIDTH / 2 + WINDOW.depth - 0.035, WINDOW.bottom + h / 2, WINDOW.z)
    this.mesh.rotation.y = -Math.PI / 2
    this.mesh.userData = { frost: true, keep: true }
    this.paintMist()
    this.fog()
  }

  /** Mist that is thin in the middle and thick in the corners, with a few frost crystals. */
  private paintMist(): void {
    const ctx = this.mist.getContext('2d')!
    const { width: w, height: h } = this.mist
    const mist = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.15, w / 2, h / 2, Math.hypot(w, h) / 2)
    mist.addColorStop(0, 'rgba(228, 236, 245, 0.8)')
    mist.addColorStop(1, 'rgba(240, 245, 250, 0.95)')
    ctx.fillStyle = mist
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'
    ctx.lineWidth = 1
    for (let i = 0; i < 70; i += 1) {
      // Crystals gather towards the edges of the pane.
      const edge = Math.random() < 0.5
      const x = edge ? (Math.random() < 0.5 ? Math.random() * w * 0.2 : w - Math.random() * w * 0.2) : Math.random() * w
      const y = edge ? Math.random() * h : (Math.random() < 0.5 ? Math.random() * h * 0.15 : h - Math.random() * h * 0.15)
      const r = 2 + Math.random() * 5
      for (let k = 0; k < 3; k += 1) {
        const a = (k * Math.PI) / 3 + Math.random() * 0.3
        ctx.beginPath()
        ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r)
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
        ctx.stroke()
      }
    }
  }

  /** Mists the whole pane over again. */
  fog(): void {
    this.strokes = []
    this.sinceStroke = null
    this.render()
  }

  /**
   * The mist with every stroke wiped out of it. Each stroke gets a darker rim of gathered droplets first,
   * so a drawing shows even where the snowy view behind is as pale as the mist.
   */
  private render(): void {
    const { ctx } = this
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(this.mist, 0, 0)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const trace = (width: number) => {
      ctx.lineWidth = width
      for (const stroke of this.strokes) {
        ctx.beginPath()
        ctx.moveTo(stroke[0].x, stroke[0].y)
        // A single tap still leaves a dot.
        for (const p of stroke.length > 1 ? stroke.slice(1) : [{ x: stroke[0].x + 0.1, y: stroke[0].y }]) ctx.lineTo(p.x, p.y)
        ctx.stroke()
      }
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.strokeStyle = 'rgba(84, 104, 134, 0.75)'
    trace(19)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.95)'
    trace(12)
    ctx.globalCompositeOperation = 'source-over'
    this.texture.needsUpdate = true
  }

  private toCanvas(uv: THREE.Vector2): { x: number; y: number } {
    return { x: uv.x * this.canvas.width, y: (1 - uv.y) * this.canvas.height }
  }

  /** Starts a stroke where the pane was touched (uv from a raycast). */
  start(uv: THREE.Vector2): void {
    this.strokes.push([this.toCanvas(uv)])
    this.drawing = true
    this.sinceStroke = 0
    this.render()
  }

  /** Wipes the mist along the way from the previous point. */
  stroke(uv: THREE.Vector2): void {
    if (!this.drawing) return this.start(uv)
    this.strokes[this.strokes.length - 1].push(this.toCanvas(uv))
    this.sinceStroke = 0
    this.render()
  }

  end(): void {
    this.drawing = false
  }

  step(dt: number): void {
    if (this.sinceStroke === null || this.drawing) return
    this.sinceStroke += dt
    if (this.sinceStroke > FrostedPane.REGROW) this.fog()
  }
}

/** A white «z» that floats up from the sleeping cat. */
function zTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.font = 'bold 52px Fredoka, Nunito, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 6
  ctx.strokeStyle = '#2b2140'
  ctx.strokeText('z', 32, 34)
  ctx.fillStyle = '#fdf6e3'
  ctx.fillText('z', 32, 34)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

interface CatPose {
  position: THREE.Vector3
  rotation: THREE.Euler
  scale: THREE.Vector3
}

/**
 * Left alone for two minutes, the cat lies down curled up, closes its eyes and snores little «z z z».
 * Tapping it then wakes it with a big yawn.
 */
export class CatNap {
  private head: THREE.Object3D | null
  private eyes: THREE.Object3D[]
  private mouth: THREE.Mesh
  private zs: THREE.Sprite[] = []
  /** Parts that move between sitting and lying curled up. */
  private parts: THREE.Object3D[] = []
  private idle = 0
  /** 0 awake … 1 fast asleep. */
  private sleep = 0
  private asleep = false
  /** Seconds since the yawn began, or null. */
  private yawn: number | null = null

  constructor(cat: THREE.Object3D) {
    this.head = cat.getObjectByName('head') ?? null
    // The eyes are the groups in the head; everything else there is a plain mesh.
    this.eyes = this.head ? this.head.children.filter((o) => o.type === 'Group') : []
    cat.traverse((o) => {
      if (o.userData.curl) this.parts.push(o)
    })
    this.mouth = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), new THREE.MeshStandardMaterial({ color: '#7a2a3a', roughness: 0.7 }))
    this.mouth.position.set(0.062, -0.034, 0)
    this.mouth.scale.set(0.5, 0.01, 1)
    this.mouth.visible = false
    this.head?.add(this.mouth)
    const map = zTexture()
    for (let i = 0; i < 3; i += 1) {
      const sprite = new THREE.Sprite(noOutline(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 })) as THREE.SpriteMaterial)
      sprite.visible = false
      cat.add(sprite)
      this.zs.push(sprite)
    }
  }

  /** Something happened in the room: the cat stays awake a while longer (once asleep, only a tap wakes it). */
  poke(): void {
    this.idle = 0
  }

  /** The cat was tapped. True when it was asleep: it yawns instead of being petted. */
  tap(): boolean {
    this.idle = 0
    if (!this.asleep) return false
    this.asleep = false
    this.yawn = 0
    return true
  }

  /** Lying down, getting up or yawning: the cat moves more than its breath. */
  get moving(): boolean {
    return this.yawn !== null || (this.sleep !== 0 && this.sleep !== 1)
  }

  /** Whether the head is being moved by the nap or the yawn this frame (petting then waits). */
  get busy(): boolean {
    return this.sleep > 0.001 || this.yawn !== null
  }

  step(dt: number, time: number, reducedMotion: boolean): void {
    this.idle += dt
    if (!this.asleep && this.yawn === null && this.idle > CAT_SLEEP_AFTER) this.asleep = true
    const target = this.asleep ? 1 : 0
    this.sleep = reducedMotion ? target : THREE.MathUtils.lerp(this.sleep, target, 1 - Math.exp(-dt * (this.asleep ? 0.8 : 4)))
    if (Math.abs(this.sleep - target) < 0.002) this.sleep = target

    let eyesOpen = 1 - this.sleep
    let nod = this.sleep * -0.32
    let roll = this.sleep * 0.16
    if (this.yawn !== null) {
      this.yawn += dt
      const t = Math.min(1, this.yawn / 2)
      // Head back, mouth wide, eyes squeezed shut; then a little shake and the eyes open again.
      const open = Math.sin(Math.PI * Math.min(1, t / 0.75))
      nod += open * 0.38
      eyesOpen = t < 0.75 ? 0.08 : (t - 0.75) / 0.25
      this.mouth.visible = open > 0.02
      this.mouth.scale.set(0.5 + open * 0.3, 0.01 + open * 1.1, 1 + open * 0.2)
      if (t >= 1) {
        this.yawn = null
        this.mouth.visible = false
      }
    }
    // Lie down curled up, and sit up again on waking. Ease in and out so it settles softly.
    const lying = this.sleep * this.sleep * (3 - 2 * this.sleep)
    let headRot: THREE.Euler | null = null
    for (const part of this.parts) {
      const sit = part.userData.sit as CatPose
      const curl = part.userData.curl as CatPose
      part.position.lerpVectors(sit.position, curl.position, lying)
      const sx = THREE.MathUtils.lerp(sit.scale.x, curl.scale.x, lying)
      const sy = THREE.MathUtils.lerp(sit.scale.y, curl.scale.y, lying)
      const sz = THREE.MathUtils.lerp(sit.scale.z, curl.scale.z, lying)
      // The body's height also breathes, so the scene scales it from baseY.
      if (part.userData.baseY !== undefined) part.userData.baseY = sy
      else part.scale.y = sy
      part.scale.x = sx
      part.scale.z = sz
      const rotation = new THREE.Euler(
        THREE.MathUtils.lerp(sit.rotation.x, curl.rotation.x, lying),
        THREE.MathUtils.lerp(sit.rotation.y, curl.rotation.y, lying),
        THREE.MathUtils.lerp(sit.rotation.z, curl.rotation.z, lying),
      )
      if (part === this.head) headRot = rotation
      // The tail's sway and the head's nod are set elsewhere.
      else if (part.name !== 'tail') part.rotation.copy(rotation)
    }
    if (this.head && this.busy) {
      const base = headRot ?? (this.head.userData.baseRot as THREE.Euler)
      // Breathing deeply while asleep.
      const breath = this.asleep && !reducedMotion ? Math.sin(time * 1.1) * 0.03 * this.sleep : 0
      this.head.rotation.set(base.x + roll, base.y, base.z + nod + breath)
    }
    for (const eye of this.eyes) eye.scale.y = Math.max(0.08, eyesOpen)

    this.zs.forEach((z, i) => {
      const show = this.asleep && this.sleep > 0.6
      z.visible = show
      if (!show) return
      const phase = ((reducedMotion ? 0.3 : time * 0.33) + i / 3) % 1
      // They rise from the head, which lies low on the paws.
      z.position.set(0.14 + phase * 0.05, 0.16 + phase * 0.22, 0.04 + Math.sin(phase * 5 + i) * 0.03)
      z.scale.setScalar(0.035 + phase * 0.05)
      ;(z.material as THREE.SpriteMaterial).opacity = Math.sin(Math.PI * phase) * (this.sleep - 0.6) / 0.4
    })
  }
}
