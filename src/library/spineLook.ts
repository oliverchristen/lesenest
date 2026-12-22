import type { Book } from '../types'
import { colorFor } from './colors'

/** Gold-white of the lettering; the cloth is darkened until this reads well on it. */
const LETTERING: Rgb = [255, 240, 205]
const MIN_CONTRAST = 4.5

/** How a spine is decorated; each has its own rules in index.css. */
export const BINDINGS = ['bands', 'label', 'frame', 'plain'] as const
export type Binding = (typeof BINDINGS)[number]

/** Page count assumed for books whose catalogue record has none, as in the 3D room. */
const DEFAULT_PAGES = 250
const MIN_WIDTH = 38
const MAX_WIDTH = 112

export interface SpineLook {
  width: number
  height: number
  cloth: string
  binding: Binding
}

type Rgb = [number, number, number]

function hash(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  return h
}

/** Spine width in px: the more pages, the wider. The lower end still leaves room for a title and a fingertip. */
export function spineWidth(pages?: number): number {
  return Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, 30 + (pages || DEFAULT_PAGES) * 0.08)))
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contrast of the lettering on a cloth colour (WCAG ratio). */
export function letteringContrast(cloth: Rgb): number {
  return (luminance(LETTERING) + 0.05) / (luminance(cloth) + 0.05)
}

/** The book's own colour as a deep cloth shade; a small shift per book keeps neighbours apart. */
export function clothFor(id: string): Rgb {
  const hex = colorFor(id)
  const base = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
  const h = hash(id)
  const shift = [((h >>> 4) % 25) - 12, ((h >>> 9) % 25) - 12, ((h >>> 14) % 25) - 12]
  let shade = 0.94 - ((h >>> 19) % 4) * 0.08
  const at = (k: number) => base.map((v, i) => Math.round(Math.min(255, Math.max(0, v + shift[i])) * k)) as Rgb
  while (letteringContrast(at(shade)) < MIN_CONTRAST) shade -= 0.03
  return at(shade)
}

export function spineLook(book: Pick<Book, 'id' | 'pages'>): SpineLook {
  const h = hash(book.id)
  return {
    width: spineWidth(book.pages),
    height: 212 + (h % 6) * 8,
    cloth: `rgb(${clothFor(book.id).join(' ')})`,
    binding: BINDINGS[(h >>> 7) % BINDINGS.length],
  }
}

export interface SpineText {
  lines: string[]
  fontSize: number
  /** Whether there is room for the author's surname beside the title. */
  author: boolean
}

/** Width of a text in px at a font size. */
export type Measure = (text: string, fontSize: number) => number

export const LINE_HEIGHT = 1.1
export const AUTHOR_SPACE = 16
const MAX_FONT = 19
const MIN_FONT = 10

function wrap(words: string[], fits: (line: string) => boolean): string[] {
  const lines: string[] = []
  for (const word of words) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word
    if (lines.length && fits(joined)) lines[lines.length - 1] = joined
    else lines.push(word)
  }
  return lines
}

/** Breaks the lines as evenly as possible without needing one more. */
function balance(words: string[], length: number, width: (line: string) => number): string[] {
  let best = wrap(words, (line) => width(line) <= length)
  for (let limit = length - 4; limit > 0; limit -= 4) {
    const lines = wrap(words, (line) => width(line) <= limit)
    if (lines.length > best.length) break
    best = lines
  }
  return best
}

/**
 * Sets a title along the spine as large as it fits, on as many lines as the thickness allows. The lines are
 * broken here and not by the browser, which cuts words in vertical text. Only a title that is too long
 * even at the smallest size ends in «…».
 */
export function fitTitle(title: string, length: number, thickness: number, measure: Measure, wantsAuthor = false): SpineText {
  const words = title.trim().split(/\s+/)
  const attempt = (space: number, smallest: number) => {
    for (let fontSize = MAX_FONT; fontSize >= smallest; fontSize -= 1) {
      const fits = (line: string) => measure(line, fontSize) <= length
      const lines = wrap(words, fits)
      if (lines.length * fontSize * LINE_HEIGHT <= space && lines.every(fits)) {
        return { lines: balance(words, length, (line) => measure(line, fontSize)), fontSize }
      }
    }
    return null
  }
  // The author only gets a place that the title can spare without becoming small.
  const withAuthor = wantsAuthor ? attempt(thickness - AUTHOR_SPACE, 14) : null
  if (withAuthor) return { ...withAuthor, author: true }
  const alone = attempt(thickness, MIN_FONT)
  if (alone) return { ...alone, author: false }

  const fits = (line: string) => measure(line, MIN_FONT) <= length
  const rows = Math.max(1, Math.floor(thickness / (MIN_FONT * LINE_HEIGHT)))
  const all = wrap(words, fits)
  const lines = all.slice(0, rows).map((line, i) => {
    if (fits(line) && (i < rows - 1 || all.length <= rows)) return line
    let cut = line
    while (cut.length > 1 && !fits(`${cut}…`)) cut = cut.slice(0, -1)
    return `${cut.trimEnd()}…`
  })
  return { lines, fontSize: MIN_FONT, author: false }
}
