/** A line of text read from a book cover, with its box in image pixels. */
export interface CoverLine {
  text: string
  confidence: number
  top: number
  height: number
}

const MAX_WORDS = 10

/** Letters (any script) and digits; everything else read off a cover is noise. */
function clean(text: string): string {
  return text
    .replace(/[^\p{L}\p{N}'’\- ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** True for lines that look like words rather than texture read as text. */
function looksLikeWords(text: string): boolean {
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  const words = text.split(' ').filter((w) => /\p{L}{2,}/u.test(w))
  return letters >= 3 && letters / text.replace(/ /g, '').length > 0.7 && words.length > 0
}

/**
 * Builds a search query from the text on a cover. Title and author are usually the biggest type,
 * so the tallest confident lines are kept, in reading order from the top.
 */
function candidatesOf(lines: CoverLine[]): CoverLine[] {
  return lines
    .filter((l) => l.confidence >= 40)
    .map((l) => ({ ...l, text: clean(l.text) }))
    .filter((l) => looksLikeWords(l.text))
}

/** How much readable text a pass found: confident letters, weighted by how sure the engine was. */
export function coverScore(lines: CoverLine[]): number {
  return candidatesOf(lines).reduce((sum, l) => sum + (l.text.match(/\p{L}/gu)?.length ?? 0) * l.confidence, 0)
}

/** Everything that was read, one line each, to show when no query came out of it. */
export function readText(lines: CoverLine[]): string {
  return lines.map((l) => clean(l.text)).filter((t) => t.length > 1).join(' · ')
}

/** The lines the query is made of: the biggest confident ones, in reading order from the top. */
function titleLines(lines: CoverLine[]): CoverLine[] {
  const candidates = candidatesOf(lines)
  if (candidates.length === 0) return []
  const tallest = Math.max(...candidates.map((l) => l.height))
  return candidates
    .filter((l) => l.height >= tallest * 0.35)
    .sort((a, b) => b.height - a.height)
    .slice(0, 4)
    .sort((a, b) => a.top - b.top)
}

export function coverQuery(lines: CoverLine[]): string {
  const words = titleLines(lines).flatMap((l) => l.text.split(' ')).filter(Boolean)
  return words.slice(0, MAX_WORDS).join(' ')
}

/**
 * True when the query was read clearly enough to search for it straight away. Decorative cover lettering
 * often comes out as a few confident-looking letters ("ALL" for a drawn title); those are not trusted.
 */
export function coverQueryIsSure(lines: CoverLine[]): boolean {
  const title = titleLines(lines)
  if (title.length === 0) return false
  const letters = title.reduce((sum, l) => sum + (l.text.match(/\p{L}/gu)?.length ?? 0), 0)
  const confidence = title.reduce((sum, l) => sum + l.confidence * l.text.length, 0) / title.reduce((sum, l) => sum + l.text.length, 0)
  const words = title.flatMap((l) => l.text.split(' ')).filter(Boolean)
  const lettersIn = (w: string) => w.match(/\p{L}/gu)?.length ?? 0
  const longWord = words.some((w) => lettersIn(w) >= 4)
  // Fragments of a misread line come out as short scraps ("cl n Ill chen bis zum Plat"): real titles have few.
  const scraps = words.filter((w) => lettersIn(w) === 2 && !/^\p{Lu}?\p{Ll}{1,2}$/u.test(w)).length + words.filter((w) => lettersIn(w) === 1 && !/^[AaIiOoYyEeàÀèÈ]$/u.test(w)).length
  const mixedCase = words.some((w) => /\p{Ll}\p{Lu}|^\p{Lu}\p{Lu}\p{Ll}|^[Il1|]{2,}$/u.test(w))
  return letters >= 6 && longWord && confidence >= 75 && scraps === 0 && !mixedCase
}

/** Tesseract languages to read a cover with, by UI language. Romansh covers are read with German. */
export function ocrLanguages(uiLanguage: string): string[] {
  const own = { de: 'deu', fr: 'fra', it: 'ita', rm: 'deu' }[uiLanguage.slice(0, 2)]
  return own ? [own, 'eng'] : ['eng']
}
