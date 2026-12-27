import type { LibraryBook, Shelf } from '../types'

// All sizes in metres. The entrance area lies at z > 0, the corridor runs towards -z.
export const CORRIDOR_WIDTH = 2.8
export const CEILING = 3.2
export const ENTRANCE_DEPTH = 7.5
export const ENTRANCE_WIDTH = 6
export const UNIT_WIDTH = 0.9
export const SHELF_DEPTH = 0.32
export const BOARD_THICKNESS = 0.03
export const BOARD_Y = [0.1, 0.52, 0.94, 1.36, 1.78, 2.2, 2.62, 3.04]
/** Rows at eye level hold the user's books; the others hold old library books. */
export const USER_ROWS = [3, 2, 4]
export const DECOR_ROWS = [0, 1, 5, 6]
const UNIT_PADDING = 0.04
/**
 * Render layer of everything that can be seen from outside during the flight to the chalet. The corridor is far
 * longer than the chalet, and the landscape behind the window ends in flat backdrops, so while the door is
 * closed the camera draws only this layer.
 */
export const OUTSIDE_LAYER = 1

// ---------- endless corridor ----------
// Beyond the user's shelves the corridor repeats every LOOP_UNITS shelf units. Walking a period too deep
// moves the camera back by exactly one period, walking back moves it forward again: everything in view looks
// the same, the corridor never ends, and the way back is as long as the way in.
export const LOOP_UNITS = 30
/** 27 m: a whole number of shelf units, ceiling beams (1.5 m), lamps (2.7 m) and floor tiles (1 m). */
export const LOOP_PERIOD = LOOP_UNITS * UNIT_WIDTH
export const BEAM_SPACING = 1.5
export const LAMP_START = 7.1
export const LAMP_SPACING = 2.7
/** How far ahead the corridor must be built; the fog hides everything beyond. */
export const VIEW_DISTANCE = 30
/** The loop starts at most this many units in, so the fixed room geometry is long enough. */
const MAX_LOOP_START_UNITS = 2 * LOOP_UNITS
/** Floor, ceiling and lamps reach this far: the furthest the camera can be, plus the view distance. */
export const CORRIDOR_END = -(MAX_LOOP_START_UNITS * UNIT_WIDTH + LOOP_PERIOD + 2 * VIEW_DISTANCE + 3)
export const LAMP_COUNT = Math.floor((LAMP_START - CORRIDOR_END - 2) / LAMP_SPACING) + 1

/** First shelf unit of the repeating part: after the user's shelves, on a whole period. */
export function loopStartUnits(used: Record<'left' | 'right', number>): number {
  const userUnits = Math.ceil(Math.max(used.left, used.right) / UNIT_WIDTH - 1e-6)
  return Math.min(MAX_LOOP_START_UNITS, Math.max(LOOP_UNITS, Math.ceil(userUnits / LOOP_UNITS) * LOOP_UNITS))
}

/** Shelf units per wall: up to the furthest point the camera reaches plus the view distance. */
export function unitsPerWall(loopStart: number): number {
  return loopStart + LOOP_UNITS + Math.ceil((2 * VIEW_DISTANCE + 3) / UNIT_WIDTH)
}

/** The unit whose old books a unit shows, so that the repeating part really repeats. */
export function decorUnit(index: number, loopStart: number): number {
  return index < loopStart ? index : loopStart + ((index - loopStart) % LOOP_UNITS)
}

/**
 * The camera stays in a band one period long, a view distance into the repeating part, so that in both
 * directions it only ever sees repeating corridor. Returns how many periods to move it back towards the
 * entrance (positive) or, when it has been moved before (`periods`), forward again (negative).
 */
export function loopShift(z: number, loopStart: number, periods: number): number {
  const near = -loopStart * UNIT_WIDTH - VIEW_DISTANCE
  const far = near - LOOP_PERIOD
  if (z < far) return Math.ceil((far - z) / LOOP_PERIOD)
  if (periods > 0 && z > near) return -Math.min(periods, Math.ceil((z - near) / LOOP_PERIOD))
  return 0
}

export const lampZ = (index: number) => LAMP_START - index * LAMP_SPACING

/**
 * Lamps around depth z that get one of `count` moving lights, as [lamp index, light index] pairs.
 * A lamp always uses light (index % count), so lights never jump between lamps that are both in view.
 */
export function lampWindow(z: number, first: number, count: number): [number, number][] {
  const centre = Math.round((LAMP_START - z) / LAMP_SPACING)
  const start = Math.min(Math.max(first, centre - Math.floor(count / 2)), LAMP_COUNT - count)
  return Array.from({ length: count }, (_, i) => [start + i, (start + i) % count])
}
const TABLE_STACK_MAX = 6

export type Wall = 'left' | 'right'

export interface ShelfSlot {
  id: string
  units: number
  width: number
  wall: Wall
  /** Distance along the wall where the shelf starts (from z = 0 towards -z). */
  start: number
  x: number
  z: number
  rotY: number
}

export interface BookTarget {
  x: number
  y: number
  z: number
  rotY: number
  lying: boolean
  /** Where the book is: on one of the user's shelves (with its id), on the reading table or in the crate. */
  place: 'shelf' | 'table' | 'crate'
  shelfId?: string
}

export interface Layout {
  shelves: ShelfSlot[]
  books: Map<string, BookTarget>
  /** Length of each wall taken by the user's shelves. */
  used: Record<Wall, number>
  /** The empty unit after the user's shelves that invites the next book; null when not asked for. */
  invite: ShelfSlot | null
}

/** Id of the inviting empty unit; never the id of a real shelf. */
export const INVITE_ID = '__invite'

export function hash(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  return h
}

export function bookSize(book: LibraryBook) {
  const pages = book.pages ?? 250
  return {
    thickness: Math.min(0.07, Math.max(0.026, 0.018 + pages / 11000)),
    height: 0.27 + (hash(book.id) % 10) / 100,
    depth: 0.21,
  }
}

export function wallX(wall: Wall): number {
  const x = CORRIDOR_WIDTH / 2 - SHELF_DEPTH / 2
  return wall === 'left' ? -x : x
}

/** Converts a point in shelf space (x along the shelf, z towards the corridor) to the world. */
export function shelfToWorld(slot: Pick<ShelfSlot, 'wall' | 'x' | 'z'>, lx: number, lz: number): { x: number; z: number } {
  return slot.wall === 'left' ? { x: slot.x + lz, z: slot.z - lx } : { x: slot.x - lz, z: slot.z + lx }
}

const TABLE_READING_MAX = 3

/** Books on the little table: the wish list as a stack, the books being read lying next to it. */
/** The table stands turned by this angle; its long side runs along local x. */
export const TABLE_ROT_Y = Math.PI / 2 + 0.5

/** Converts a point on the table top (local x along the long side) to the world. */
export function tableToWorld(lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(TABLE_ROT_Y), s = Math.sin(TABLE_ROT_Y)
  return { x: TABLE.x + lx * c + lz * s, z: TABLE.z - lx * s + lz * c }
}

/** Where things lie on the table, along its long side: wish-list stack, book being read, cup (furniture). */
export const TABLE_SPOTS = { stack: -0.3, reading: 0.02, cup: 0.33 }

export function tableBooks(books: LibraryBook[]): LibraryBook[] {
  return [
    ...books.filter((b) => b.status === 'wantToRead').slice(0, TABLE_STACK_MAX),
    ...books.filter((b) => b.status === 'reading').slice(0, TABLE_READING_MAX),
  ]
}

/**
 * Where every shelf and book goes. With `invite`, one empty unit follows the user's shelves: its rows at
 * eye level stay free for the next book, so the room always shows where a new book will go.
 */
export function computeLayout(shelves: Shelf[], books: LibraryBook[], invite = false): Layout {
  const onTable = new Set(tableBooks(books).map((b) => b.id))
  const sorted = [...books].sort((a, b) => a.addedAt.localeCompare(b.addedAt))
  const used: Record<Wall, number> = { left: 0, right: 0 }
  const slots: ShelfSlot[] = []
  const targets = new Map<string, BookTarget>()
  const usable = UNIT_WIDTH - UNIT_PADDING * 2

  for (const shelf of shelves) {
    const own = sorted.filter((b) => b.shelfId === shelf.id && !onTable.has(b.id))
    let unit = 0, row = 0, x = 0
    const placed: { book: LibraryBook; lx: number; y: number; depth: number }[] = []
    for (const book of own) {
      const size = bookSize(book)
      if (x + size.thickness > usable) {
        x = 0
        row += 1
        if (row >= USER_ROWS.length) { row = 0; unit += 1 }
      }
      placed.push({ book, lx: unit * UNIT_WIDTH + UNIT_PADDING + x + size.thickness / 2, y: BOARD_Y[USER_ROWS[row]] + BOARD_THICKNESS / 2 + size.height / 2, depth: size.depth })
      x += size.thickness + 0.003
    }
    const units = unit + 1
    const width = units * UNIT_WIDTH
    // Shelves stand side by side; a new one goes to the wall with more free room.
    const wall: Wall = used.left <= used.right ? 'left' : 'right'
    const slot: ShelfSlot = { id: shelf.id, units, width, wall, start: used[wall], x: wallX(wall), z: -(used[wall] + width / 2), rotY: wall === 'left' ? Math.PI / 2 : -Math.PI / 2 }
    used[wall] += width
    slots.push(slot)
    for (const p of placed) {
      const lz = SHELF_DEPTH / 2 - p.depth / 2 - 0.015
      const w = shelfToWorld(slot, p.lx - width / 2, lz)
      targets.set(p.book.id, { x: w.x, y: p.y, z: w.z, rotY: slot.rotY, lying: false, place: 'shelf', shelfId: shelf.id })
    }
  }

  let inviteSlot: ShelfSlot | null = null
  if (invite) {
    const wall: Wall = used.left <= used.right ? 'left' : 'right'
    inviteSlot = { id: INVITE_ID, units: 1, width: UNIT_WIDTH, wall, start: used[wall], x: wallX(wall), z: -(used[wall] + UNIT_WIDTH / 2), rotY: wall === 'left' ? Math.PI / 2 : -Math.PI / 2 }
    used[wall] += UNIT_WIDTH
  }

  // Wish list: a stack on the little table at the entrance.
  let stackY = TABLE.top
  let readingY = TABLE.top
  for (const book of books.filter((b) => onTable.has(b.id) && b.status === 'reading')) {
    const size = bookSize(book)
    const spot = tableToWorld(TABLE_SPOTS.reading, 0)
    targets.set(book.id, { x: spot.x, y: readingY + size.thickness / 2, z: spot.z, rotY: TABLE_ROT_Y + ((hash(book.id) % 5) - 2) * 0.04, lying: true, place: 'table' })
    readingY += size.thickness
  }
  for (const book of books.filter((b) => onTable.has(b.id) && b.status !== 'reading')) {
    const size = bookSize(book)
    const spot = tableToWorld(TABLE_SPOTS.stack, 0)
    targets.set(book.id, { x: spot.x, y: stackY + size.thickness / 2, z: spot.z, rotY: TABLE_ROT_Y - Math.PI / 2 + ((hash(book.id) % 7) - 3) * 0.05, lying: true, place: 'table' })
    stackY += size.thickness
  }

  // Books without a shelf lie in the crate.
  const unsorted = sorted.filter((b) => !onTable.has(b.id) && (b.shelfId === null || !shelves.some((s) => s.id === b.shelfId)))
  const stacks = [0, 0]
  unsorted.forEach((book, i) => {
    const size = bookSize(book)
    const column = i % 2
    targets.set(book.id, {
      x: CRATE.x,
      y: CRATE.y + stacks[column] + size.thickness / 2,
      z: CRATE.z + (column === 0 ? -0.12 : 0.12),
      rotY: ((hash(book.id) % 5) - 2) * 0.08,
      lying: true,
      place: 'crate',
    })
    stacks[column] += size.thickness
  })

  return { shelves: slots, books: targets, used, invite: inviteSlot }
}

export const WINDOW = { z: 3.3, width: 1.4, bottom: 0.85, top: 2.5, depth: 0.34 }
export const TABLE = { x: -1.12, z: 3.0, top: 0.42 }
export const CRATE = { x: 1.7, y: 0.05, z: 0.75 }
export const START = { x: 0.35, z: 7.0 }
