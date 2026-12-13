import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface Props {
  onAccept: () => Promise<void>
  onDecline: () => void
  onClose: () => void
}

/**
 * Asks for consent to AI suggestions. Says what goes where, links the privacy policy and needs the reader
 * to confirm being 18 or older; nothing is switched on without the «Switch on» button.
 */
export function AiConsentDialog({ onAccept, onDecline, onClose }: Props) {
  const { t } = useTranslation()
  const [adult, setAdult] = useState(false)
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const accept = async () => {
    setState('saving')
    try {
      await onAccept()
    } catch {
      setState('failed')
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="ai-consent-title" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="detail ai-consent">
        <button type="button" className="close" onClick={onClose} aria-label={t('book.close')}>×</button>
        <h2 id="ai-consent-title">{t('forYou.consent.title')}</h2>
        <p>{t('forYou.consent.what')}</p>
        <p>{t('forYou.consent.data')}</p>
        <p>
          {t('forYou.consent.more')} <a href="#privacy" onClick={onClose}>{t('legal.privacy')}</a>
        </p>
        <label className="ai-consent-adult">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          <span>{t('forYou.consent.adult')}</span>
        </label>
        {state === 'failed' && <p className="scanner-error" role="alert">{t('forYou.consent.failed')}</p>}
        <div className="actions">
          <button type="button" className="primary" disabled={!adult || state === 'saving'} onClick={() => void accept()}>{t('forYou.consent.accept')}</button>
          <button type="button" disabled={state === 'saving'} onClick={onDecline}>{t('forYou.consent.decline')}</button>
        </div>
      </div>
    </div>
  )
}
