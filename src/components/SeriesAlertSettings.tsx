import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, Backend } from '../backend'
import { IosInstallSteps } from './InstallCard'
import { currentSubscription, pushSupport, subscribe, forgetPushDevice } from '../series/push'

type Push = 'checking' | 'off' | 'on' | 'saving' | 'denied' | 'failed'

/** Settings for new volumes of a series: the in-app hint (on by default) and push messages (off by default). */
export function SeriesAlertSettings({ backend, account }: { backend: Backend; account: Account }) {
  const { t } = useTranslation()
  const [hint, setHint] = useState<'idle' | 'saving' | 'failed'>('idle')
  const support = pushSupport()
  const [push, setPush] = useState<Push>('checking')
  const [installSteps, setInstallSteps] = useState(false)

  useEffect(() => {
    if (support !== 'yes') return
    let cancelled = false
    currentSubscription()
      .then((sub) => { if (!cancelled) setPush(sub ? 'on' : Notification.permission === 'denied' ? 'denied' : 'off') })
      .catch(() => { if (!cancelled) setPush('off') })
    return () => { cancelled = true }
  }, [support])

  const hintsOn = !account.seriesHintsOffAt
  const switchHints = async () => {
    setHint('saving')
    try {
      await backend.setSeriesHints(!hintsOn)
      setHint('idle')
    } catch {
      setHint('failed')
    }
  }

  const switchPush = async () => {
    const wasOn = push === 'on'
    setPush('saving')
    try {
      if (wasOn) {
        await forgetPushDevice(backend)
        setPush('off')
      } else {
        await backend.addPushDevice(await subscribe())
        setPush('on')
      }
    } catch (error) {
      setPush(error instanceof Error && error.message === 'denied' ? 'denied' : error instanceof Error && error.message === 'dismissed' ? 'off' : 'failed')
    }
  }

  return (
    <div className="account-series">
      <p><strong>{t('series.settings.title')}</strong></p>
      <p className="muted">{t('series.settings.what')}</p>
      <label className="account-switch">
        <input type="checkbox" checked={hintsOn} disabled={hint === 'saving'} onChange={() => void switchHints()} />
        <span>{t('series.settings.inApp')}</span>
      </label>
      {hint === 'failed' && <p className="scanner-error" role="alert">{t('series.settings.failed')}</p>}
      {support === 'install' && (
        <>
          <p className="muted">{t('series.settings.pushInstall')}</p>
          {installSteps ? <IosInstallSteps /> : (
            <button type="button" className="link install-how" onClick={() => setInstallSteps(true)}>{t('install.how')}</button>
          )}
        </>
      )}
      {support === 'no' && <p className="muted">{t('series.settings.pushUnsupported')}</p>}
      {support === 'yes' && (
        <>
          <label className="account-switch">
            <input type="checkbox" checked={push === 'on'} disabled={push === 'checking' || push === 'saving' || push === 'denied'} onChange={() => void switchPush()} />
            <span>{t('series.settings.push')}</span>
          </label>
          {push === 'denied' && <p className="muted">{t('series.settings.pushDenied')}</p>}
          {push === 'failed' && <p className="scanner-error" role="alert">{t('series.settings.failed')}</p>}
        </>
      )}
    </div>
  )
}
