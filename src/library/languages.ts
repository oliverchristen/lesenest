// Open Library uses MARC language codes; Intl.DisplayNames needs ISO 639-1.
const MARC_TO_ISO: Record<string, string> = {
  ger: 'de', eng: 'en', fre: 'fr', ita: 'it', roh: 'rm', spa: 'es', por: 'pt', dut: 'nl',
  pol: 'pl', rus: 'ru', swe: 'sv', dan: 'da', nor: 'no', fin: 'fi', cze: 'cs', hun: 'hu',
  gre: 'el', tur: 'tr', jpn: 'ja', chi: 'zh', kor: 'ko', ara: 'ar', heb: 'he', lat: 'la',
}

export function languageName(marcCode: string, uiLanguage: string): string {
  const iso = MARC_TO_ISO[marcCode]
  if (!iso) return marcCode.toUpperCase()
  try {
    const name = new Intl.DisplayNames([uiLanguage, 'de'], { type: 'language' }).of(iso)
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : iso.toUpperCase()
  } catch {
    return iso.toUpperCase()
  }
}

/** Short label for a book: its edition language, else up to three work languages. */
export function bookLanguageLabel(language: string | undefined, languages: string[], uiLanguage: string): string | null {
  if (language) return languageName(language, uiLanguage)
  if (!languages.length) return null
  const names = languages.slice(0, 3).map((l) => languageName(l, uiLanguage))
  return languages.length > 3 ? `${names.join(', ')} +${languages.length - 3}` : names.join(', ')
}

/** Two-letter code for tight spaces, e.g. 'DE' for 'ger'. */
export function languageCode(marcCode: string): string {
  return (MARC_TO_ISO[marcCode] ?? marcCode).toUpperCase()
}
