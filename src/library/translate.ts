/**
 * Translation on the reader's device with the browser's built-in Translator API. Free, and the text goes to
 * no service. Only some browsers have it: Chrome and Edge on computers, Chrome on Android from version 161.
 */
interface TranslatorApi {
  availability(options: { sourceLanguage: string; targetLanguage: string }): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>
  create(options: { sourceLanguage: string; targetLanguage: string }): Promise<{ translate(text: string): Promise<string>; destroy(): void }>
}

const api = () => (globalThis as { Translator?: TranslatorApi }).Translator

export async function canTranslate(sourceLanguage: string, targetLanguage: string): Promise<boolean> {
  try {
    return ((await api()?.availability({ sourceLanguage, targetLanguage })) ?? 'unavailable') !== 'unavailable'
  } catch {
    return false
  }
}

/** Has to be called from a tap: the browser may first download the language pack, which it only allows then. */
export async function translate(text: string, sourceLanguage: string, targetLanguage: string): Promise<string> {
  const translator = await api()!.create({ sourceLanguage, targetLanguage })
  try {
    // Paragraph by paragraph, so the line breaks survive.
    const lines: string[] = []
    for (const line of text.split('\n')) lines.push(line.trim() ? await translator.translate(line) : '')
    return lines.join('\n')
  } finally {
    translator.destroy()
  }
}
