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
export function coverQuery(lines: CoverLine[]): string {
  const candidates = lines
    .filter((l) => l.confidence >= 50)
    .map((l) => ({ ...l, text: clean(l.text) }))
    .filter((l) => looksLikeWords(l.text))
  if (candidates.length === 0) return ''
  const tallest = Math.max(...candidates.map((l) => l.height))
  const big = candidates
    .filter((l) => l.height >= tallest * 0.35)
    .sort((a, b) => b.height - a.height)
    .slice(0, 4)
    .sort((a, b) => a.top - b.top)
  const words = big.flatMap((l) => l.text.split(' ')).filter(Boolean)
  return words.slice(0, MAX_WORDS).join(' ')
}

/** Tesseract languages to read a cover with, by UI language. Romansh covers are read with German. */
export function ocrLanguages(uiLanguage: string): string[] {
  const own = { de: 'deu', fr: 'fra', it: 'ita', rm: 'deu' }[uiLanguage.slice(0, 2)]
  return own ? [own, 'eng'] : ['eng']
}
