/** The author's other apps, linked in the footer, in the page language where they have one. */
export const albumizeUrl = (lang: string) => `https://albumize.pages.dev/${lang.startsWith('en') ? 'en/' : ''}`
const ARTGRADER_LANGUAGES = ['de', 'en', 'fr', 'it', 'rm']
export const artgraderUrl = (lang: string) => {
  const code = lang.slice(0, 2)
  return `https://oliverchristen.github.io/ArtGrader/${ARTGRADER_LANGUAGES.includes(code) ? code : 'de'}/`
}
