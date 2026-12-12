import * as THREE from 'three'

const SERIF = 'Georgia, "Times New Roman", serif'

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return [c, c.getContext('2d')!]
}

function toTexture(c: HTMLCanvasElement, srgb = true, repeat = false): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(c)
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
  }
  return texture
}

/** Small deterministic random generator. */
export function random(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5
    return ((s >>> 0) % 100000) / 100000
  }
}

function smoothNoise(size: number, seed: number): (x: number, y: number) => number {
  const rnd = random(seed)
  const grid = Array.from({ length: size * size }, () => rnd())
  const at = (x: number, y: number) => grid[((y % size + size) % size) * size + ((x % size + size) % size)]
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y)
    const fx = x - xi, fy = y - yi
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx
    return a + (b - a) * sy
  }
}

export interface Surface { map: THREE.Texture; bump: THREE.Texture }

/**
 * Oak strip parquet: 1024 px = 1 m. Planks run along the texture's v axis.
 * Returns a colour map and a bump map with grain and joints.
 */
export function oakParquet(): Surface {
  const size = 1024
  const [c, ctx] = canvas(size, size)
  const [bc, bctx] = canvas(size, size)
  const img = ctx.createImageData(size, size)
  const bump = bctx.createImageData(size, size)
  const noise = smoothNoise(64, 7)
  const plankW = 128
  const plankL = 512
  const rnd = random(42)
  const offsets = Array.from({ length: size / plankW }, () => Math.floor(rnd() * plankL))
  const tones = Array.from({ length: 64 }, () => rnd())
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const col = Math.floor(x / plankW)
      const yy = (y + offsets[col]) % size
      const row = Math.floor(yy / plankL)
      const plank = (col * 7 + row * 13) % 64
      const lx = x % plankW
      const ly = yy % plankL
      const tone = tones[plank]
      // Grain: long wavy lines along the plank, with darker growth rings.
      const warp = noise(x / 40 + plank * 3, y / 160) * 9
      const ring = Math.sin((lx + warp + tone * 50) * 0.55) * 0.5 + 0.5
      const fine = noise(x / 3, y / 60 + plank)
      const knot = noise(x / 90 + plank, y / 90) > 0.86 ? 0.75 : 1
      let shade = (0.82 + tone * 0.22) * (0.9 + ring * 0.1) * (0.94 + fine * 0.08) * knot
      const joint = lx < 2 || ly < 2
      if (joint) shade *= 0.45
      const i = (y * size + x) * 4
      img.data[i] = Math.min(255, 196 * shade)
      img.data[i + 1] = Math.min(255, 146 * shade)
      img.data[i + 2] = Math.min(255, 92 * shade)
      img.data[i + 3] = 255
      const b = joint ? 40 : 150 + ring * 50 + fine * 30
      bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = b
      bump.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  bctx.putImageData(bump, 0, 0)
  return { map: toTexture(c, true, true), bump: toTexture(bc, false, true) }
}

/** Walnut-like wood. Grain runs along u when horizontal, along v otherwise. */
export function woodGrain(base: [number, number, number], horizontal: boolean, seed: number): THREE.CanvasTexture {
  const w = 256, h = 256
  const [c, ctx] = canvas(w, h)
  const img = ctx.createImageData(w, h)
  const noise = smoothNoise(32, seed)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const along = horizontal ? x : y
      const across = horizontal ? y : x
      const warp = noise(along / 50, across / 12) * 8
      const ring = Math.sin((across + warp) * 0.45) * 0.5 + 0.5
      const fine = noise(along / 4, across / 1.5)
      const shade = 0.82 + ring * 0.12 + fine * 0.1
      const i = (y * w + x) * 4
      img.data[i] = base[0] * shade
      img.data[i + 1] = base[1] * shade
      img.data[i + 2] = base[2] * shade
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return toTexture(c, true, true)
}

export function plaster(): THREE.CanvasTexture {
  const size = 256
  const [c, ctx] = canvas(size, size)
  const img = ctx.createImageData(size, size)
  const noise = smoothNoise(32, 3)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const n = noise(x / 8, y / 8) * 0.6 + noise(x / 2, y / 2) * 0.4
      const s = 0.93 + n * 0.07
      const i = (y * size + x) * 4
      img.data[i] = 236 * s; img.data[i + 1] = 222 * s; img.data[i + 2] = 198 * s; img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return toTexture(c, true, true)
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

const STATUS_COLORS: Record<string, string> = { read: '#4f8a5c', reading: '#3aa6b0', wantToRead: '#e3b04b' }

/** Cloth-bound spine with gold title, language tag and a status bookmark. */
export function spineTexture(title: string, color: string, languageCode: string | null, status: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(80, 420)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 80, 420)
  // Cloth texture and rounded-spine shading.
  for (let i = 0; i < 500; i += 1) {
    ctx.fillStyle = `rgb(0 0 0 / ${Math.random() * 0.06})`
    ctx.fillRect(Math.random() * 80, Math.random() * 420, 2, 1)
  }
  const shade = ctx.createLinearGradient(0, 0, 80, 0)
  shade.addColorStop(0, 'rgb(0 0 0 / .35)')
  shade.addColorStop(0.3, 'rgb(255 255 255 / .08)')
  shade.addColorStop(0.7, 'rgb(0 0 0 / 0)')
  shade.addColorStop(1, 'rgb(0 0 0 / .35)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 80, 420)
  ctx.fillStyle = '#d8b46a'
  for (const y of [22, 30, 390, 398]) ctx.fillRect(6, y, 68, 3)

  if (languageCode) {
    ctx.fillStyle = '#f4ead3'
    ctx.fillRect(18, 42, 44, 26)
    ctx.fillStyle = '#2b2018'
    ctx.font = `700 18px ${SERIF}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(languageCode, 40, 56)
  }

  ctx.save()
  ctx.translate(40, 228)
  ctx.rotate(Math.PI / 2)
  ctx.fillStyle = '#f1d79a'
  ctx.shadowColor = 'rgb(0 0 0 / .6)'
  ctx.shadowBlur = 2
  ctx.font = `600 28px ${SERIF}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(fitText(ctx, title, 300), 0, 0)
  ctx.restore()

  const ribbon = STATUS_COLORS[status]
  if (ribbon) {
    ctx.fillStyle = ribbon
    ctx.beginPath()
    ctx.moveTo(28, 404); ctx.lineTo(52, 404); ctx.lineTo(52, 420); ctx.lineTo(28, 420)
    ctx.fill()
    ctx.fillRect(30, 360, 20, 44)
  }
  return toTexture(c)
}

/** Brass label plate with engraved category name. */
export function plaqueTexture(label: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 96)
  const g = ctx.createLinearGradient(0, 0, 0, 96)
  g.addColorStop(0, '#e8c77a')
  g.addColorStop(0.5, '#c79a45')
  g.addColorStop(1, '#9c7330')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 96)
  ctx.strokeStyle = '#6f4f1e'
  ctx.lineWidth = 4
  ctx.strokeRect(6, 6, 500, 84)
  ctx.fillStyle = '#3b2a12'
  ctx.font = `600 52px ${SERIF}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(fitText(ctx, label, 440), 256, 52)
  return toTexture(c)
}

/** Plain old library book: dark bands on a cloth spine, tinted per instance. */
export function genericSpine(): THREE.CanvasTexture {
  const [c, ctx] = canvas(32, 128)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 32, 128)
  ctx.fillStyle = 'rgb(0 0 0 / .25)'
  ctx.fillRect(0, 10, 32, 4)
  ctx.fillRect(0, 112, 32, 4)
  ctx.fillStyle = 'rgb(0 0 0 / .12)'
  ctx.fillRect(10, 40, 12, 40)
  return toTexture(c)
}

export function skyTexture(weather: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 512)
  const sky = ctx.createLinearGradient(0, 0, 0, 512)
  if (weather === 'rain') {
    sky.addColorStop(0, '#1b2530'); sky.addColorStop(1, '#3c4a57')
  } else {
    sky.addColorStop(0, '#0d1a2e'); sky.addColorStop(1, '#3a4a6b')
  }
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 512, 512)
  if (weather !== 'rain') {
    const moon = ctx.createRadialGradient(380, 110, 10, 380, 110, 90)
    moon.addColorStop(0, 'rgb(255 248 220 / .9)')
    moon.addColorStop(0.3, 'rgb(255 248 220 / .25)')
    moon.addColorStop(1, 'rgb(255 248 220 / 0)')
    ctx.fillStyle = moon
    ctx.fillRect(250, 0, 262, 240)
    ctx.fillStyle = '#fbf4dc'
    ctx.beginPath(); ctx.arc(380, 110, 26, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = 'rgb(255 255 255 / .7)'
    for (let i = 0; i < 60; i += 1) ctx.fillRect((i * 137) % 512, (i * 71) % 260, 1.5, 1.5)
  }
  const ground = weather === 'rain' ? '#2f4034' : '#dfe6ef'
  ctx.fillStyle = ground
  ctx.beginPath(); ctx.moveTo(0, 400); ctx.quadraticCurveTo(160, 350, 300, 390); ctx.quadraticCurveTo(420, 420, 512, 370); ctx.lineTo(512, 512); ctx.lineTo(0, 512); ctx.fill()
  for (const [x, y, s] of [[60, 395, 1.2], [130, 380, 0.8], [330, 400, 1], [460, 380, 1.3]]) {
    ctx.fillStyle = '#1d3a2c'
    for (let k = 0; k < 3; k += 1) {
      ctx.beginPath(); ctx.moveTo(x, y - (110 - k * 25) * s); ctx.lineTo(x - (22 + k * 10) * s, y - k * 25 * s); ctx.lineTo(x + (22 + k * 10) * s, y - k * 25 * s); ctx.fill()
    }
    if (weather !== 'rain') {
      ctx.fillStyle = 'rgb(240 245 255 / .9)'
      for (let k = 0; k < 3; k += 1) {
        ctx.beginPath(); ctx.moveTo(x, y - (110 - k * 25) * s); ctx.lineTo(x - 10 * s, y - (90 - k * 25) * s); ctx.lineTo(x + 10 * s, y - (90 - k * 25) * s); ctx.fill()
      }
    }
  }
  // A warm window far away.
  ctx.fillStyle = '#ffcf7a'
  ctx.fillRect(220, 372, 10, 8)
  return toTexture(c)
}

export function flakeTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(32, 32)
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgb(255 255 255 / 1)')
  g.addColorStop(1, 'rgb(255 255 255 / 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  return toTexture(c)
}

export function softGlow(): THREE.CanvasTexture {
  const [c, ctx] = canvas(64, 64)
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgb(255 220 160 / .9)')
  g.addColorStop(1, 'rgb(255 220 160 / 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return toTexture(c)
}
