import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Markdown } from '../legal/markdown'
import privacyGerman from '../legal/privacy.de.md?raw'

/** The privacy policy. The German text is the binding one and is shown in every UI language. */
export function PrivacyPolicy({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()

  useEffect(() => {
    window.scrollTo(0, 0)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <article className="legal" lang="de">
      <button type="button" className="legal-back" onClick={onClose}>← {t('legal.back')}</button>
      {i18n.language !== 'de' && <p className="legal-note" lang={i18n.language}>{t('legal.onlyGerman')}</p>}
      <Markdown source={privacyGerman} />
    </article>
  )
}
