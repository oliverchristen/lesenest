import { useTranslation } from 'react-i18next'
import type { InstallWay } from '../pwa/install'

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />
  </svg>
)

const AddIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </svg>
)

const MenuIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="currentColor">
    <circle cx="12" cy="5" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="12" cy="19" r="2" />
  </svg>
)

/** The taps in Chrome's menu that add a shortcut, for Android versions that cannot start the installed app. */
function ShortcutSteps() {
  const { t } = useTranslation()
  return (
    <ol className="install-steps">
      <li><span className="install-step-icon"><MenuIcon /></span><span>{t('install.shortcut.menu')}</span></li>
      <li><span className="install-step-icon"><AddIcon /></span><span>{t('install.shortcut.add')}</span></li>
    </ol>
  )
}

/** The two taps in Safari that put Lesenest on the home screen. */
export function IosInstallSteps() {
  const { t } = useTranslation()
  return (
    <ol className="install-steps">
      <li><span className="install-step-icon"><ShareIcon /></span><span>{t('install.ios.share')}</span></li>
      <li><span className="install-step-icon"><AddIcon /></span><span>{t('install.ios.add')}</span></li>
    </ol>
  )
}

interface Props {
  way: InstallWay
  /** Android: opens the browser's install dialog. iPhone and shortcut: the reader says it is done. */
  onInstall: () => void
  onLater: () => void
}

/** The offer to put Lesenest on the home screen, in the room or above the shelves. */
export function InstallCard({ way, onInstall, onLater }: Props) {
  const { t } = useTranslation()
  return (
    <div className="guide-card install-card" role="region" aria-labelledby="install-title">
      <div className="install-head">
        <img className="install-icon" src="icons/chair-192.png" alt="" width="48" height="48" />
        <h2 id="install-title">{t('install.title')}</h2>
      </div>
      <p>{t(way === 'shortcut' ? 'install.shortcut.text' : 'install.text')}</p>
      {way === 'ios' && <IosInstallSteps />}
      {way === 'shortcut' && <ShortcutSteps />}
      <div className="guide-actions">
        <button type="button" className="primary" onClick={onInstall}>{t(way === 'prompt' ? 'install.install' : 'install.done')}</button>
        <button type="button" onClick={onLater}>{t('guide.later')}</button>
      </div>
    </div>
  )
}
