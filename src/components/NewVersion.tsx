import { useTranslation } from 'react-i18next'
import { closeNewVersion } from '../pwa/newVersion'

/** The note that a newer version is online, floating above the tab bar. */
export function NewVersion() {
  const { t } = useTranslation()
  return (
    <div className="new-version">
      <span>{t('newVersion.text')}</span>
      <button type="button" className="primary" onClick={() => window.location.reload()}>{t('newVersion.reload')}</button>
      <button type="button" className="new-version-close" aria-label={t('newVersion.close')} title={t('newVersion.close')} onClick={closeNewVersion}>✕</button>
    </div>
  )
}
