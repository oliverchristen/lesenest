import type { Book } from '../types'

const CYRILLIC = /\p{Script=Cyrillic}/u
/** Letters of any script but Latin; signs shared by several scripts do not count. */
const OTHER_SCRIPT = /[^\P{L}\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u

export function hasCyrillic(text: string): boolean {
  return CYRILLIC.test(text)
}

/** Whether every letter is one a reader of the Latin alphabet knows. */
export function isLatinScript(text: string): boolean {
  return !OTHER_SCRIPT.test(text)
}

/** The usual German transcription (Duden); letters whose sound depends on their neighbours are handled below. */
const LETTERS: Record<string, string> = {
  а: 'a', б: 'b', в: 'w', г: 'g', д: 'd', е: 'e', ж: 'sch', з: 's', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'ch', ц: 'z', ч: 'tsch', ш: 'sch', щ: 'schtsch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'ju', я: 'ja',
  // Ukrainian, Belarusian, Serbian and Macedonian
  і: 'i', ї: 'ji', є: 'je', ґ: 'g', ў: 'u', ј: 'j', љ: 'lj', њ: 'nj', ћ: 'c', ђ: 'dj', џ: 'dsch', ѓ: 'gj', ќ: 'kj', ѕ: 'ds',
  // Russian spelling before 1918
  ѣ: 'e', ѳ: 'f', ѵ: 'i',
}
const VOWELS = 'аеёиоуыэюяіїєѣ'

function transcribeWord(word: string): string {
  const lower = word.toLowerCase()
  if (lower === 'александр') return 'Alexander'
  let out = ''
  for (let i = 0; i < lower.length; i++) {
    const c = lower[i]
    const before = lower[i - 1] ?? ''
    const after = lower[i + 1] ?? ''
    let latin = LETTERS[c] ?? (CYRILLIC.test(c) ? '' : c)
    if (c === 'е' && (!before || VOWELS.includes(before) || 'ьъ'.includes(before))) latin = 'je'
    else if (c === 'ё') latin = before && 'жчшщ'.includes(before) ? 'o' : 'jo'
    else if (c === 'о' && before === 'ь') latin = 'jo'
    else if (c === 'й' && !before) latin = 'j'
    // Endings: «Dostojewski», «Bely»
    else if (c === 'й' && !after && 'иы'.includes(before)) latin = ''
    else if (c === 'к' && after === 'с') latin = 'x'
    else if (c === 'с' && before === 'к') latin = ''
    else if (c === 'с' && before && after && VOWELS.includes(before) && VOWELS.includes(after)) latin = 'ss'
    out += word[i] !== c ? latin.charAt(0).toUpperCase() + latin.slice(1) : latin
  }
  return word.length > 1 && word === word.toUpperCase() ? out.toUpperCase() : out
}

/** Writes Cyrillic words in Latin letters, the way German books spell them; everything else stays. */
export function toLatin(text: string): string {
  if (!hasCyrillic(text)) return text
  // Single characters for й and ё, without the stress marks of reference works.
  return text.normalize('NFC').replace(/(\p{Script=Cyrillic})[\u0300\u0301]/gu, '$1').replace(/\p{Script=Cyrillic}+/gu, transcribeWord)
}

/** A name in Latin letters. German books leave out the patronymic: «Anton Tschechow», not «Anton Pawlowitsch Tschechow». */
export function latinName(name: string): string {
  if (!hasCyrillic(name)) return name
  return toLatin(name.normalize('NFC').trim().replace(/^(\S+)\s+\S+(?:вич|вна|ична)\s+(\S+)$/iu, '$1 $2'))
}

/** The book with title, authors and series free of Cyrillic; the same object when there is nothing to change. */
export function latinBook<T extends Book>(book: T): T {
  if (!hasCyrillic([book.title, ...book.authors, book.series?.name ?? ''].join(' '))) return book
  return {
    ...book,
    title: toLatin(book.title),
    authors: book.authors.map(latinName),
    ...(book.series ? { series: { ...book.series, name: toLatin(book.series.name) } } : {}),
  }
}
