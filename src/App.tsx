import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAccount } from './backend/useAccount'
import { AccountMenu } from './components/AccountMenu'
import { BookDetail } from './components/BookDetail'
import { PrivacyPolicy } from './components/PrivacyPolicy'
import { LibraryView } from './components/LibraryView'
import { SearchView } from './components/SearchView'
import { UI_LANGUAGES } from './i18n'
import { useLibrary } from './library/useLibrary'
import type { Book } from './types'

type View = 'discover' | 'library'

// The privacy policy has its own address so it can be linked from outside (e.g. sign-in mails).
const PRIVACY_HASH = '#privacy'
// First published address, kept working for links already shared.
const OLD_PRIVACY_HASH = '#datenschutz'

function isPrivacyHash(): boolean {
  if (window.location.hash === OLD_PRIVACY_HASH) history.replaceState(null, '', PRIVACY_HASH)
  return window.location.hash === PRIVACY_HASH
}

export default function App() {
  const { t, i18n } = useTranslation()
  const { backend, account } = useAccount()
  const remote = useMemo(() => (backend && account ? { accountId: account.id, library: backend.library(account) } : null), [backend, account])
  const library = useLibrary(remote)

  // Sign-in emails follow the language the app was last used in.
  useEffect(() => {
    if (backend && account) backend.setLanguage(i18n.language).catch(() => {})
  }, [backend, account, i18n.language])
  const [view, setView] = useState<View>('discover')
  const [openBook, setOpenBook] = useState<Book | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [showPrivacy, setShowPrivacy] = useState(isPrivacyHash)

  useEffect(() => {
    const onHash = () => setShowPrivacy(isPrivacyHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const closePrivacy = useCallback(() => {
    if (isPrivacyHash()) history.replaceState(null, '', window.location.pathname + window.location.search)
    setShowPrivacy(false)
  }, [])

  useEffect(() => {
    document.title = t('app.title')
  }, [t, i18n.language])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(id)
  }, [toast])

  return (
    <div className="app">
      <header className="top">
        <h1>{t('app.title')}</h1>
        <div className="top-actions">
        <label className="ui-language" title={t('app.uiLanguage')}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
          </svg>
          <span className="sr-only">{t('app.uiLanguage')}</span>
          <select value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
            {UI_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.code.toUpperCase()} · {l.label}</option>)}
          </select>
        </label>
        {backend && <AccountMenu backend={backend} account={account} syncStatus={library.syncStatus} onRetry={library.retrySync} />}
        </div>
      </header>

      <main>
        {showPrivacy
          ? <PrivacyPolicy onClose={closePrivacy} />
          : view === 'discover'
            ? <SearchView library={library} onOpen={setOpenBook} onAdded={setToast} />
            : <LibraryView library={library} onOpen={setOpenBook} />}
      </main>

      <footer className="site-footer">
        <a href={PRIVACY_HASH}>{t('legal.privacy')}</a>
        <a href="https://github.com/oliverchristen/lesenest" target="_blank" rel="noreferrer">{t('legal.sourceCode')}</a>
      </footer>

      <nav className="tabs">
        {(['discover', 'library'] as View[]).map((v) => (
          <button key={v} type="button" className={view === v ? 'active' : ''} aria-current={view === v && !showPrivacy} onClick={() => { setView(v); closePrivacy() }}>
            {t(`nav.${v}`)}
            {v === 'library' && library.books.length > 0 && <span className="count">{library.books.length}</span>}
          </button>
        ))}
      </nav>

      {openBook && <BookDetail book={openBook} library={library} onClose={() => setOpenBook(null)} onAdded={setToast} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
