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

/**
 * Weathered chalet boards, 512 px = 1 m. Boards of varying width run along v, with knots and dark joints.
 * Tiles in both directions.
 */
export function chaletBoards(seed = 21): Surface {
  const size = 512
  const [c, ctx] = canvas(size, size)
  const [bc, bctx] = canvas(size, size)
  const img = ctx.createImageData(size, size)
  const bump = bctx.createImageData(size, size)
  const rnd = random(seed)
  const noise = smoothNoise(32, seed)
  // Board edges across the texture, 11 to 24 cm wide; the last board takes the rest.
  const edges = [0]
  while (edges[edges.length - 1] < size - 120) edges.push(edges[edges.length - 1] + Math.round(56 + rnd() * 66))
  edges.push(size)
  const tones = edges.map(() => [0.78 + rnd() * 0.34, rnd()])
  const knots = Array.from({ length: 4 }, () => ({ x: rnd() * size, y: rnd() * size, r: 9 + rnd() * 8 }))
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let b = 0
      while (edges[b + 1] <= x) b += 1
      const [tone, hue] = tones[b]
      const local = x - edges[b]
      const width = edges[b + 1] - edges[b]
      const warp = noise(x / 12 + b * 3, y / 60) * 10
      const ring = Math.sin((local + warp) * 0.5 + b) * 0.5 + 0.5
      const fine = noise(x / 1.5, y / 9)
      let shade = tone * (0.8 + ring * 0.1 + fine * 0.14 + noise(x / 30, y / 30) * 0.08)
      let height = 0.6 + ring * 0.15 + fine * 0.2
      for (const k of knots) {
        const dx = (((x - k.x + size * 1.5) % size) - size / 2) / k.r
        const dy = (((y - k.y + size * 1.5) % size) - size / 2) / (k.r * 1.6)
        const d = dx * dx + dy * dy
        if (d < 1) { shade *= 0.45 + d * 0.4; height -= 0.2 }
        else if (d < 4) shade *= 0.9 + d * 0.025
      }
      if (local < 2 || local >= width - 1) { shade *= 0.32; height = 0.05 }
      const i = (y * size + x) * 4
      img.data[i] = Math.min(255, (160 + hue * 12) * shade)
      img.data[i + 1] = Math.min(255, (132 + hue * 6) * shade)
      img.data[i + 2] = Math.min(255, (104 - hue * 8) * shade)
      img.data[i + 3] = 255
      const v = Math.max(0, Math.min(255, height * 255))
      bump.data[i] = v; bump.data[i + 1] = v; bump.data[i + 2] = v; bump.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  bctx.putImageData(bump, 0, 0)
  return { map: toTexture(c, true, true), bump: toTexture(bc, false, true) }
}

/** Dry-stacked grey slate, 512 px = 1 m: flat stones in rough courses with dark gaps. Tiles in both directions. */
export function stackedStone(seed = 41): Surface {
  const size = 512
  const [c, ctx] = canvas(size, size)
  const [bc, bctx] = canvas(size, size)
  const rnd = random(seed)
  ctx.fillStyle = '#3a3836'
  ctx.fillRect(0, 0, size, size)
  bctx.fillStyle = '#000'
  bctx.fillRect(0, 0, size, size)
  const stones: { x: number; y: number; w: number; h: number; g: number }[] = []
  for (let y = 0; y < size;) {
    const h = Math.min(size - y, Math.round(22 + rnd() * 34))
    for (let x = -rnd() * 80; x < size;) {
      const w = Math.round(60 + rnd() * 160)
      stones.push({ x, y, w, h, g: rnd() })
      x += w
    }
    y += h
  }
  for (const s of stones) {
    for (const dx of [-size, 0, size]) {
      const x = s.x + dx + 3, y = s.y + 3, w = s.w - 6 - rnd() * 6, h = s.h - 5 - rnd() * 4
      if (x > size || x + w < 0) continue
      const base = 120 + s.g * 70
      const grad = ctx.createLinearGradient(0, y, 0, y + h)
      grad.addColorStop(0, `rgb(${base + 14},${base + 14},${base + 12})`)
      grad.addColorStop(1, `rgb(${base - 22},${base - 21},${base - 20})`)
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, Math.min(h / 2, 9))
      ctx.fill()
      bctx.fillStyle = `rgb(${170 + s.g * 60},${170 + s.g * 60},${170 + s.g * 60})`
      bctx.beginPath()
      bctx.roundRect(x, y, w, h, Math.min(h / 2, 9))
      bctx.fill()
    }
  }
  // Grain and flaky layers in the stone.
  const img = ctx.getImageData(0, 0, size, size)
  const bimg = bctx.getImageData(0, 0, size, size)
  const noise = smoothNoise(32, seed + 1)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4
      const n = noise(x / 6, y / 2) * 0.6 + noise(x / 1.5, y / 1.5) * 0.4
      const s = 0.86 + n * 0.22
      img.data[i] *= s; img.data[i + 1] *= s; img.data[i + 2] *= s
      bimg.data[i] = bimg.data[i + 1] = bimg.data[i + 2] = Math.min(255, bimg.data[i] * (0.85 + n * 0.3))
    }
  }
  ctx.putImageData(img, 0, 0)
  bctx.putImageData(bimg, 0, 0)
  return { map: toTexture(c, true, true), bump: toTexture(bc, false, true) }
}

/**
 * A soft flame tongue for additive sprites: white-yellow core, orange body, red fading rim.
 * The flame stands on the bottom edge of the texture.
 */
export function flameTexture(): THREE.CanvasTexture {
  const w = 128, h = 256
  const [c, ctx] = canvas(w, h)
  const img = ctx.createImageData(w, h)
  const noise = smoothNoise(16, 91)
  for (let y = 0; y < h; y += 1) {
    const v = 1 - y / h
    // Teardrop: wide and round at the base, a soft point at the top.
    const width = 0.95 * Math.pow(1 - v, 1.1) * Math.min(1, Math.sqrt(v * 7))
    for (let x = 0; x < w; x += 1) {
      const u = (x / w) * 2 - 1 + (noise(x / 24, y / 30) - 0.5) * 0.25 * v
      const edge = width > 0 ? 1 - Math.abs(u) / width : 0
      const k = Math.max(0, edge) ** 1.4 * Math.min(1, (1 - v) * 3)
      const core = Math.max(0, k - 0.45) / 0.55
      const i = (y * w + x) * 4
      img.data[i] = 255 * Math.min(1, 0.75 + k)
      img.data[i + 1] = 255 * Math.min(1, 0.25 + k * 0.6 + core * 0.4)
      img.data[i + 2] = 255 * Math.min(1, 0.04 + core * 0.6)
      img.data[i + 3] = 255 * Math.min(1, k * 1.3)
    }
  }
  ctx.putImageData(img, 0, 0)
  return toTexture(c)
}

/** Speckled grey granite. */
export function granite(): THREE.CanvasTexture {
  const size = 256
  const [c, ctx] = canvas(size, size)
  const img = ctx.createImageData(size, size)
  const rnd = random(53)
  for (let i = 0; i < size * size * 4; i += 4) {
    const r = rnd()
    const v = r > 0.93 ? 70 + rnd() * 40 : r < 0.08 ? 215 : 150 + rnd() * 30
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v + 4; img.data[i + 3] = 255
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
/** Colour of a book's page edges. */
export const PAGES_COLOR = '#efe4cc'

/**
 * Where things are on a book's texture (u from 0 to 1): the spine on the left, then a strip of the
 * cover colour and a strip of page colour. The whole book is one material, drawn in one go.
 */
export const BOOK_UV = { spineEnd: 80 / 128, cover: 104 / 128 - 12 / 128, pages: 1 - 12 / 128 }

/** A book's texture: its spine with title, language and reading ribbon, its cover colour and its pages. */
export function bookTexture(title: string, color: string, languageCode: string | null, status: string): THREE.CanvasTexture {
  const [c, ctx] = canvas(128, 420)
  ctx.fillStyle = color
  ctx.fillRect(80, 0, 24, 420)
  ctx.fillStyle = PAGES_COLOR
  ctx.fillRect(104, 0, 24, 420)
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

/** Hand-written card in the empty shelf: a big plus and the invitation, wrapped onto up to three lines. */
export function inviteCardTexture(label: string): THREE.CanvasTexture {
  // A printed place card, like the ones bookshops stand on a shelf: cream paper, a fine gold frame.
  const [c, ctx] = canvas(416, 544)
  const paper = ctx.createLinearGradient(0, 0, 0, 544)
  paper.addColorStop(0, '#fcf5e4')
  paper.addColorStop(1, '#f1e4c6')
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, 416, 544)
  ctx.strokeStyle = '#b48a3c'
  ctx.lineWidth = 5
  ctx.strokeRect(22, 22, 372, 500)
  ctx.lineWidth = 2
  ctx.strokeRect(34, 34, 348, 476)
  // A small open book as the emblem.
  ctx.save()
  ctx.translate(208, 132)
  ctx.strokeStyle = '#a4503a'
  ctx.fillStyle = '#a4503a'
  ctx.lineWidth = 5
  ctx.lineJoin = 'round'
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(0, -18)
    ctx.quadraticCurveTo(side * 26, -34, side * 54, -26)
    ctx.lineTo(side * 54, 26)
    ctx.quadraticCurveTo(side * 26, 18, 0, 34)
    ctx.closePath()
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(0, -18)
  ctx.lineTo(0, 34)
  ctx.stroke()
  ctx.restore()
  // Words, then a little flourish below.
  ctx.fillStyle = '#3a2a3f'
  ctx.font = `600 54px ${SERIF}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const lines: string[] = []
  for (const word of label.split(/\s+/)) {
    const last = lines[lines.length - 1]
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= 320) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  const shown = lines.slice(0, 3)
  const top = 300 - (shown.length - 1) * 32
  shown.forEach((line, i) => ctx.fillText(fitText(ctx, line, 340), 208, top + i * 64))
  const below = top + (shown.length - 1) * 64 + 66
  ctx.strokeStyle = '#b48a3c'
  ctx.lineWidth = 2
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(208 + side * 16, below)
    ctx.lineTo(208 + side * 70, below)
    ctx.stroke()
  }
  ctx.fillStyle = '#b48a3c'
  ctx.beginPath()
  ctx.moveTo(208, below - 7)
  ctx.lineTo(215, below)
  ctx.lineTo(208, below + 7)
  ctx.lineTo(201, below)
  ctx.closePath()
  ctx.fill()
  return toTexture(c)
}

/** The spine of a book still to come: a soft line of light round an almost clear middle. */
export function ghostSpineTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(64, 384)
  ctx.fillStyle = 'rgba(255, 228, 170, 0.1)'
  ctx.beginPath()
  ctx.roundRect(8, 8, 48, 368, 8)
  ctx.fill()
  ctx.shadowColor = 'rgba(255, 214, 140, 0.9)'
  ctx.shadowBlur = 10
  ctx.strokeStyle = 'rgba(255, 236, 196, 1)'
  ctx.lineWidth = 4
  ctx.stroke()
  return toTexture(c)
}
