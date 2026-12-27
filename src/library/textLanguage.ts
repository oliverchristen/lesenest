export type TextLanguage = 'de' | 'en' | 'fr' | 'it'

/** Frequent short words that hardly occur in the other three languages. */
const COMMON_WORDS: Record<TextLanguage, Set<string>> = {
  de: new Set('der das und ist ein eine einen einer eines den dem des zu mit sich nicht auf für von wird im auch als er sie wie bei aus nach ihre seine'.split(' ')),
  en: new Set('the and of to is his her with that this from by who as was are has have it for they their its when an'.split(' ')),
  fr: new Set('le les des et est une dans du au aux qui que pour sur avec son sa ses pas ce cette elle il par ils leur'.split(' ')),
  it: new Set('il gli della del di che è una un nel nella con per sono suo sua le dei delle si da al alla non più'.split(' ')),
}

/** The language a text is written in, by its most frequent small words; undefined when too short or unclear. */
export function detectTextLanguage(text: string): TextLanguage | undefined {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? []
  const [best, second] = (Object.keys(COMMON_WORDS) as TextLanguage[])
    .map((language) => ({ language, hits: words.filter((w) => COMMON_WORDS[language].has(w)).length }))
    .sort((a, b) => b.hits - a.hits)
  return best.hits >= 3 && best.hits >= second.hits * 1.5 ? best.language : undefined
}
