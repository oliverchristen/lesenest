import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Markdown } from '../legal/markdown'
import de from '../legal/privacy.de.md?raw'
import en from '../legal/privacy.en.md?raw'
import fr from '../legal/privacy.fr.md?raw'
import it from '../legal/privacy.it.md?raw'
import rm from '../legal/privacy.rm.md?raw'

const TEXTS: Record<string, string> = { de, en, fr, it, rm }

/** The privacy policy in the UI language. Translations note that the German text prevails. */
export function PrivacyPolicy({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language in TEXTS ? i18n.language : 'de'

  useEffect(() => {
    window.scrollTo(0, 0)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <article className="legal" lang={language}>
      <button type="button" className="legal-back" onClick={onClose}>← {t('legal.back')}</button>
      {language !== 'de' && <p className="legal-note">{t('legal.translationNote')}</p>}
      <Markdown source={TEXTS[language]} />
    </article>
  )
}
